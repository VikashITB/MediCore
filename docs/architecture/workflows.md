# MediCore workflow state machines

All timestamps are stored as UTC. Availability is evaluated against UTC when no provider-specific timezone is configured.

```mermaid
stateDiagram-v2
  [*] --> scheduled
  scheduled --> checked_in: check in
  checked_in --> in_progress: start encounter
  in_progress --> completed: complete
  scheduled --> cancelled: cancel
  checked_in --> cancelled: permitted cancellation
```

```mermaid
stateDiagram-v2
  [*] --> open: encounter created
  open --> closed: complete encounter
  open --> cancelled: cancel encounter
```

```mermaid
stateDiagram-v2
  [*] --> ordered
  ordered --> collected
  collected --> in_progress
  in_progress --> completed
  ordered --> cancelled
  collected --> cancelled
```

Appointment creation checks configured provider availability, then relies on PostgreSQL's GiST exclusion constraint for the final concurrency-safe overlap decision. Cancelling an appointment releases its half-open slot and evaluates the oldest matching waitlist entry, emitting a `MOCK` notification audit event.

## Laboratory results

Result creation is transactional. The API locks the parent `lab_orders` row with `SELECT ... FOR UPDATE` before inspecting existing results or inserting a new one. This serializes concurrent submissions without changing historical data. Preliminary results remain repeatable; a final result is allowed only when no final or corrected result exists. A corrected result is allowed after a final result, but only one corrected result may be recorded. Further final or corrected submissions return HTTP 409. Successful creations write `LAB_RESULT_CREATED` in the same transaction.
