// Package ext_study_journal implements the Study Journal full-stack extension
// module (/api/ext/study-journal/*), isolated from host internal packages via
// github.com/LinearBits/linear-pad/shared/extcontract.
package ext_study_journal

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strings"
	"sync/atomic"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-pad/shared/extcontract"
	"github.com/LinearBits/linear-pad/shared/httputil"
)

const (
	FeatureFlagKey    = "ext_study_journal_enabled"
	maxRequestBytes   = 16 << 10
	maxTakeawayChars  = 4000
	maxInvariantChars = 2000
	maxLanguageChars  = 48
)

var itemIDPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$`)

// SessionAuth is the minimal viewer resolver required by Study Journal routes.
type SessionAuth = extcontract.SessionAuth

// FeatureGateFn checks whether a site feature flag is enabled.
type FeatureGateFn = extcontract.FeatureGateFn

// Handler serves /api/ext/study-journal/* and background lifecycle hooks.
type Handler struct {
	store       Store
	auth        SessionAuth
	gate        FeatureGateFn
	workerTicks atomic.Int64
	verifiedBus atomic.Int64
}

// NewHandler constructs a Study Journal Handler. When store is nil, an
// in-memory store is used so unit tests and database-less local runs work.
func NewHandler(store Store, auth SessionAuth, events extcontract.LearningEventSubscriber, gate FeatureGateFn) *Handler {
	if store == nil {
		store = NewMemoryStore()
	}
	h := &Handler{
		store: store,
		auth:  auth,
		gate:  gate,
	}
	if events != nil {
		events.SubscribeProblemVerified(h.Name(), h.onProblemVerified)
		events.SubscribeLessonCompleted(h.Name(), h.onLessonCompleted)
	}
	return h
}

// Name satisfies app.Module.
func (*Handler) Name() string { return "study-journal" }

// CheckHealth satisfies app.HealthModule (mounted at GET /api/ext/study-journal/_health).
func (h *Handler) CheckHealth(ctx context.Context) error {
	if h == nil || h.store == nil {
		return errors.New("study-journal store not initialized")
	}
	return h.store.Ping(ctx)
}

// StartWorkers satisfies app.WorkerSource.
func (h *Handler) StartWorkers(ctx context.Context, run func(name string, fn func(ctx context.Context))) {
	run("housekeeping", func(workerCtx context.Context) {
		ticker := time.NewTicker(5 * time.Minute)
		defer ticker.Stop()
		h.workerTicks.Add(1)
		for {
			select {
			case <-workerCtx.Done():
				return
			case <-ticker.C:
				h.workerTicks.Add(1)
			}
		}
	})
}

// WorkerTicks reports housekeeping iterations for tests and diagnostics.
func (h *Handler) WorkerTicks() int64 { return h.workerTicks.Load() }

// Register mounts Study Journal routes on mux.
func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/ext/study-journal/entries", h.handleList)
	mux.HandleFunc("PUT /api/ext/study-journal/entries/{itemId}", h.handleUpsert)
	mux.HandleFunc("DELETE /api/ext/study-journal/entries/{itemId}", h.handleDelete)
}

func (h *Handler) requireMember(w http.ResponseWriter, r *http.Request) (string, bool) {
	if h.gate != nil && !h.gate(r.Context(), FeatureFlagKey) {
		httputil.WriteErr(w, http.StatusNotFound, "study journal extension is disabled")
		return "", false
	}
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "authentication unavailable")
		return "", false
	}
	viewer, code, msg := h.auth.ViewerFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return "", false
	}
	if viewer.IsAnonymous || strings.TrimSpace(viewer.ID) == "" {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return "", false
	}
	return viewer.ID, true
}

func validItemID(id string) bool {
	return itemIDPattern.MatchString(id) && id != "." && id != ".."
}

func (h *Handler) handleList(w http.ResponseWriter, r *http.Request) {
	profileID, ok := h.requireMember(w, r)
	if !ok {
		return
	}
	itemID := strings.TrimSpace(r.URL.Query().Get("itemId"))
	if itemID != "" && !validItemID(itemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid itemId")
		return
	}
	entries, err := h.store.List(r.Context(), profileID, itemID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not list journal entries")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"entries": entries})
}

func (h *Handler) handleUpsert(w http.ResponseWriter, r *http.Request) {
	profileID, ok := h.requireMember(w, r)
	if !ok {
		return
	}
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	if !validItemID(itemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid itemId")
		return
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxRequestBytes))
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "entry payload too large")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "could not read body")
		return
	}
	var body struct {
		Takeaway      string `json:"takeaway"`
		InvariantNote string `json:"invariantNote"`
		Language      string `json:"language"`
	}
	if err := json.Unmarshal(raw, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	takeaway := strings.TrimSpace(body.Takeaway)
	invariant := strings.TrimSpace(body.InvariantNote)
	language := strings.TrimSpace(body.Language)
	if takeaway == "" || utf8.RuneCountInString(takeaway) > maxTakeawayChars {
		httputil.WriteErr(w, http.StatusBadRequest, "takeaway must be 1-4000 characters")
		return
	}
	if utf8.RuneCountInString(invariant) > maxInvariantChars {
		httputil.WriteErr(w, http.StatusBadRequest, "invariantNote must be at most 2000 characters")
		return
	}
	if utf8.RuneCountInString(language) > maxLanguageChars {
		httputil.WriteErr(w, http.StatusBadRequest, "language must be at most 48 characters")
		return
	}
	// Postgres text cannot hold a NUL; the insert failed and answered 500.
	if strings.ContainsRune(takeaway+invariant+language, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "entry text must not contain NUL characters")
		return
	}

	entry, err := h.store.Upsert(r.Context(), profileID, UpsertInput{
		ItemID:        itemID,
		Language:      language,
		Takeaway:      takeaway,
		InvariantNote: invariant,
	})
	if errors.Is(err, ErrEntryLimit) {
		httputil.WriteErr(w, http.StatusConflict, "journal entry limit reached")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save journal entry")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"entry": entry})
}

func (h *Handler) handleDelete(w http.ResponseWriter, r *http.Request) {
	profileID, ok := h.requireMember(w, r)
	if !ok {
		return
	}
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	if !validItemID(itemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid itemId")
		return
	}
	err := h.store.Delete(r.Context(), profileID, itemID)
	if errors.Is(err, ErrNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "entry not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not delete journal entry")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) onProblemVerified(ctx context.Context, e extcontract.ProblemVerifiedEvent) {
	if e.ProfileID == "" || e.ProblemID == "" {
		return
	}
	if h.gate != nil && !h.gate(ctx, FeatureFlagKey) {
		return
	}
	h.verifiedBus.Add(1)
	_ = h.store.IncrementVerifiedSolve(ctx, e.ProfileID, e.ProblemID, e.Language)
}

func (h *Handler) onLessonCompleted(ctx context.Context, e extcontract.LessonCompletedEvent) {
	if e.ProfileID == "" || e.LessonID == "" {
		return
	}
	if h.gate != nil && !h.gate(ctx, FeatureFlagKey) {
		return
	}
	_ = h.store.IncrementVerifiedSolve(ctx, e.ProfileID, e.LessonID, "")
}
