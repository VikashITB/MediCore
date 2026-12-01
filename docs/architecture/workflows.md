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
