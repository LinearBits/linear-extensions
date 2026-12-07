package ext_study_journal

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

const MaxEntriesPerAccount = 500

var (
	ErrNotFound   = errors.New("ext_study_journal: entry not found")
	ErrEntryLimit = errors.New("ext_study_journal: entry limit reached")
)

// Entry represents a learner's study journal note for one problem or lesson.
type Entry struct {
	ItemID         string    `json:"itemId"`
	Language       string    `json:"language"`
	Takeaway       string    `json:"takeaway"`
	InvariantNote  string    `json:"invariantNote"`
	VerifiedSolves int       `json:"verifiedSolves"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

// UpsertInput carries validated fields for creating or updating an entry.
type UpsertInput struct {
	ItemID        string
	Language      string
	Takeaway      string
	InvariantNote string
}

// Store persists per-account journal entries.
type Store interface {
	List(ctx context.Context, profileID string, itemID string) ([]Entry, error)
	Upsert(ctx context.Context, profileID string, input UpsertInput) (Entry, error)
	Delete(ctx context.Context, profileID string, itemID string) error
	IncrementVerifiedSolve(ctx context.Context, profileID string, itemID string, language string) error
	Ping(ctx context.Context) error
}

func parseUUID(id string) (pgtype.UUID, error) {
	var uid pgtype.UUID
	if err := uid.Scan(id); err != nil {
		return uid, fmt.Errorf("invalid uuid: %w", err)
	}
	return uid, nil
}

// Repository backs Store with PostgreSQL over public.ext_study_journal_entries.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository returns a PostgreSQL Repository, or nil when pool is nil.
func NewRepository(pool *pgxpool.Pool) *Repository {
	if pool == nil {
		return nil
	}
	return &Repository{pool: pool}
}

func (r *Repository) Ping(ctx context.Context) error {
	if r == nil || r.pool == nil {
		return nil
	}
	var one int
	return r.pool.QueryRow(ctx, `select 1`).Scan(&one)
}

func (r *Repository) List(ctx context.Context, profileID string, itemID string) ([]Entry, error) {
	uid, err := parseUUID(profileID)
	if err != nil {
		return nil, err
	}
	var rows pgx.Rows
	if strings.TrimSpace(itemID) != "" {
		rows, err = r.pool.Query(ctx, `
select item_id, language, takeaway, invariant_note, verified_solves, created_at, updated_at
from public.ext_study_journal_entries
where profile_id = $1 and item_id = $2
order by updated_at desc`, uid, itemID)
	} else {
		rows, err = r.pool.Query(ctx, `
select item_id, language, takeaway, invariant_note, verified_solves, created_at, updated_at
from public.ext_study_journal_entries
where profile_id = $1
order by updated_at desc`, uid)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	entries := []Entry{}
	for rows.Next() {
		var e Entry
		if err := rows.Scan(
			&e.ItemID,
			&e.Language,
			&e.Takeaway,
			&e.InvariantNote,
			&e.VerifiedSolves,
			&e.CreatedAt,
			&e.UpdatedAt,
		); err != nil {
			return nil, err
		}
		entries = append(entries, e)
	}
	return entries, rows.Err()
}

func (r *Repository) Upsert(ctx context.Context, profileID string, input UpsertInput) (Entry, error) {
	uid, err := parseUUID(profileID)
	if err != nil {
		return Entry{}, err
	}
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return Entry{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	if _, err := tx.Exec(ctx,
		`select pg_advisory_xact_lock(hashtextextended('ext_study_journal:' || $1::text, 0))`,
		uid,
	); err != nil {
		return Entry{}, err
	}

	var otherCount int
	if err := tx.QueryRow(ctx, `
select count(*) from public.ext_study_journal_entries
where profile_id = $1 and item_id <> $2`, uid, input.ItemID).Scan(&otherCount); err != nil {
		return Entry{}, err
	}
	if otherCount >= MaxEntriesPerAccount {
		return Entry{}, ErrEntryLimit
	}

	var out Entry
	if err := tx.QueryRow(ctx, `
insert into public.ext_study_journal_entries (profile_id, item_id, language, takeaway, invariant_note)
values ($1, $2, $3, $4, $5)
on conflict (profile_id, item_id)
do update set
  language = excluded.language,
  takeaway = excluded.takeaway,
  invariant_note = excluded.invariant_note,
  updated_at = now()
returning item_id, language, takeaway, invariant_note, verified_solves, created_at, updated_at`,
		uid, input.ItemID, input.Language, input.Takeaway, input.InvariantNote,
	).Scan(
		&out.ItemID,
		&out.Language,
		&out.Takeaway,
		&out.InvariantNote,
		&out.VerifiedSolves,
		&out.CreatedAt,
		&out.UpdatedAt,
	); err != nil {
		return Entry{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Entry{}, err
	}
	return out, nil
}

func (r *Repository) Delete(ctx context.Context, profileID string, itemID string) error {
	uid, err := parseUUID(profileID)
	if err != nil {
		return err
	}
	tag, err := r.pool.Exec(ctx, `
delete from public.ext_study_journal_entries
where profile_id = $1 and item_id = $2`, uid, itemID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *Repository) IncrementVerifiedSolve(ctx context.Context, profileID string, itemID string, language string) error {
	uid, err := parseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.pool.Exec(ctx, `
update public.ext_study_journal_entries
set verified_solves = verified_solves + 1,
    language = case when language = '' then $3 else language end,
    updated_at = now()
where profile_id = $1 and item_id = $2`, uid, itemID, language)
	return err
}

// MemoryStore provides an in-memory Store for database-less local dev and unit tests.
type MemoryStore struct {
	mu      sync.Mutex
	byOwner map[string]map[string]Entry
}

func NewMemoryStore() *MemoryStore {
	return &MemoryStore{byOwner: map[string]map[string]Entry{}}
}

func (*MemoryStore) Ping(context.Context) error { return nil }

func (m *MemoryStore) List(_ context.Context, profileID string, itemID string) ([]Entry, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	bucket := m.byOwner[profileID]
	out := make([]Entry, 0, len(bucket))
	for _, entry := range bucket {
		if itemID != "" && entry.ItemID != itemID {
			continue
		}
		out = append(out, entry)
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].UpdatedAt.After(out[j].UpdatedAt)
	})
	return out, nil
}

func (m *MemoryStore) Upsert(_ context.Context, profileID string, input UpsertInput) (Entry, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	bucket := m.byOwner[profileID]
	if bucket == nil {
		bucket = map[string]Entry{}
		m.byOwner[profileID] = bucket
	}
	existing, exists := bucket[input.ItemID]
	if !exists && len(bucket) >= MaxEntriesPerAccount {
		return Entry{}, ErrEntryLimit
	}
	now := time.Now().UTC()
	created := now
	if exists {
		created = existing.CreatedAt
	}
	entry := Entry{
		ItemID:         input.ItemID,
		Language:       input.Language,
		Takeaway:       input.Takeaway,
		InvariantNote:  input.InvariantNote,
		VerifiedSolves: existing.VerifiedSolves,
		CreatedAt:      created,
		UpdatedAt:      now,
	}
	bucket[input.ItemID] = entry
	return entry, nil
}

func (m *MemoryStore) Delete(_ context.Context, profileID string, itemID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	bucket := m.byOwner[profileID]
	if _, ok := bucket[itemID]; !ok {
		return ErrNotFound
	}
	delete(bucket, itemID)
	return nil
}

func (m *MemoryStore) IncrementVerifiedSolve(_ context.Context, profileID string, itemID string, language string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	bucket := m.byOwner[profileID]
	entry, ok := bucket[itemID]
	if !ok {
		return nil
	}
	entry.VerifiedSolves++
	if entry.Language == "" && language != "" {
		entry.Language = language
	}
	entry.UpdatedAt = time.Now().UTC()
	bucket[itemID] = entry
	return nil
}

var (
	_ Store = (*Repository)(nil)
	_ Store = (*MemoryStore)(nil)
)
