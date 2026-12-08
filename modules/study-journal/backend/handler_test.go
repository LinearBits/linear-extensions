package ext_study_journal

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-pad/shared/extcontract"
)

type fakeAuth struct{ viewer *extcontract.Viewer }

func (f fakeAuth) ViewerFromRequest(context.Context, *http.Request) (extcontract.Viewer, int, string) {
	if f.viewer == nil {
		return extcontract.Viewer{}, http.StatusUnauthorized, "missing session"
	}
	return *f.viewer, 0, ""
}

type fakeBus struct {
	problemHandlers []func(context.Context, extcontract.ProblemVerifiedEvent)
	lessonHandlers  []func(context.Context, extcontract.LessonCompletedEvent)
}

func (b *fakeBus) SubscribeProblemVerified(_ string, fn func(context.Context, extcontract.ProblemVerifiedEvent)) {
	b.problemHandlers = append(b.problemHandlers, fn)
}

func (b *fakeBus) SubscribeLessonCompleted(_ string, fn func(context.Context, extcontract.LessonCompletedEvent)) {
	b.lessonHandlers = append(b.lessonHandlers, fn)
}

func (b *fakeBus) emitProblem(ctx context.Context, ev extcontract.ProblemVerifiedEvent) {
	for _, fn := range b.problemHandlers {
		fn(ctx, ev)
	}
}

func (b *fakeBus) emitLesson(ctx context.Context, ev extcontract.LessonCompletedEvent) {
	for _, fn := range b.lessonHandlers {
		fn(ctx, ev)
	}
}

func serveRequest(h *Handler, method, target string, body any) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	var reader *bytes.Reader
	if body != nil {
		raw, _ := json.Marshal(body)
		reader = bytes.NewReader(raw)
	} else {
		reader = bytes.NewReader(nil)
	}
	req := httptest.NewRequest(method, target, reader)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestStudyJournalCRUDAndVerifiedEvent(t *testing.T) {
	bus := &fakeBus{}
	store := NewMemoryStore()
	h := NewHandler(store, fakeAuth{viewer: &extcontract.Viewer{ID: "learner-1"}}, bus, func(_ context.Context, key string) bool {
		return key == FeatureFlagKey
	})

	if err := h.CheckHealth(context.Background()); err != nil {
		t.Fatalf("CheckHealth failed: %v", err)
	}

	putRec := serveRequest(h, http.MethodPut, "/api/ext/study-journal/entries/two-sum", map[string]string{
		"takeaway":      "Store complement indices in one pass.",
		"invariantNote": "seen[x] holds indices strictly left of i.",
		"language":      "python",
	})
	if putRec.Code != http.StatusOK {
		t.Fatalf("PUT expected 200, got %d: %s", putRec.Code, putRec.Body.String())
	}

	bus.emitProblem(context.Background(), extcontract.ProblemVerifiedEvent{
		ProfileID: "learner-1",
		ProblemID: "two-sum",
		Language:  "python",
	})

	listRec := serveRequest(h, http.MethodGet, "/api/ext/study-journal/entries?itemId=two-sum", nil)
	if listRec.Code != http.StatusOK {
		t.Fatalf("GET expected 200, got %d", listRec.Code)
	}
	var listBody struct {
		Entries []Entry `json:"entries"`
	}
	if err := json.Unmarshal(listRec.Body.Bytes(), &listBody); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(listBody.Entries) != 1 || listBody.Entries[0].VerifiedSolves != 1 {
		t.Fatalf("unexpected entries: %+v", listBody.Entries)
	}

	delRec := serveRequest(h, http.MethodDelete, "/api/ext/study-journal/entries/two-sum", nil)
	if delRec.Code != http.StatusNoContent {
		t.Fatalf("DELETE expected 204, got %d", delRec.Code)
	}
}

func TestStudyJournalHonorsAuthAndFeatureGate(t *testing.T) {
	unauth := NewHandler(nil, fakeAuth{}, nil, nil)
	if rec := serveRequest(unauth, http.MethodGet, "/api/ext/study-journal/entries", nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 when signed out, got %d", rec.Code)
	}

	bus := &fakeBus{}
	disabledStore := NewMemoryStore()
	disabled := NewHandler(disabledStore, fakeAuth{viewer: &extcontract.Viewer{ID: "learner-1"}}, bus, func(context.Context, string) bool {
		return false
	})
	if rec := serveRequest(disabled, http.MethodGet, "/api/ext/study-journal/entries", nil); rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 when flag disabled, got %d", rec.Code)
	}
	bus.emitProblem(context.Background(), extcontract.ProblemVerifiedEvent{
		ProfileID: "learner-1",
		ProblemID: "two-sum",
		Language:  "go",
	})
	bus.emitLesson(context.Background(), extcontract.LessonCompletedEvent{
		ProfileID: "learner-1",
		LessonID:  "arrays-intro",
	})
	if rows, err := disabledStore.List(context.Background(), "learner-1", ""); err != nil || len(rows) != 0 {
		t.Fatalf("expected 0 rows written while extension flag is disabled, got %d (err=%v)", len(rows), err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	disabled.StartWorkers(ctx, func(_ string, fn func(context.Context)) {
		go func() {
			defer close(done)
			fn(ctx)
		}()
	})
	cancel()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("worker did not exit on context cancel")
	}
	if disabled.WorkerTicks() < 1 {
		t.Fatal("expected worker tick on startup")
	}
}

func TestStudyJournalRejectsNulText(t *testing.T) {
	h := NewHandler(NewMemoryStore(), fakeAuth{viewer: &extcontract.Viewer{ID: "learner-1"}}, &fakeBus{}, func(context.Context, string) bool {
		return true
	})
	rec := serveRequest(h, http.MethodPut, "/api/ext/study-journal/entries/two-sum", map[string]string{
		"takeaway": "a\x00b",
	})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for a NUL in the takeaway, got %d", rec.Code)
	}
}
