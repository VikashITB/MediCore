# MediCore database ER diagram

All demonstration records are synthetic. Clinical text is intentionally kept out of audit metadata; audit records describe security-relevant actions and entity references only.

```mermaid
erDiagram
  departments ||--o{ users : contains
  departments ||--o{ providers : organizes
  users ||--o| providers : "is provider"
  users ||--o{ patients : "may own portal"
  users ||--o{ refresh_tokens : receives
  users ||--o{ audit_logs : performs
  patients ||--o{ appointments : books
  providers ||--o{ appointments : serves
  departments ||--o{ appointments : schedules
  providers ||--o{ provider_availability : has
  patients ||--o{ care_assignments : receives
  providers ||--o{ care_assignments : manages
  patients ||--o{ encounters : has
  providers ||--o{ encounters : conducts
  appointments ||--o| encounters : produces
  encounters ||--o{ diagnoses : records
  encounters ||--o{ prescriptions : produces
  patients ||--o{ prescriptions : receives
  encounters ||--o{ lab_orders : creates
  patients ||--o{ lab_orders : receives
  lab_orders ||--o{ lab_results : returns
  patients ||--o{ invoices : billed
  invoices ||--o{ invoice_items : contains
  patients ||--o{ consents : grants
  patients ||--o{ waitlist : joins
  providers ||--o{ waitlist : targets
  departments ||--o{ waitlist : targets

  departments { uuid id PK; text code UK; text name UK; boolean active }
  users { uuid id PK; uuid department_id FK; user_role role; text email UK; text password_hash }
  patients { uuid id PK; text medical_record_number UK; date date_of_birth; boolean synthetic_data }
  providers { uuid id PK; uuid user_id FK; uuid department_id FK; text license_number UK }
  provider_availability { uuid id PK; uuid provider_id FK; smallint day_of_week; time start_time; time end_time }
  appointments { uuid id PK; uuid patient_id FK; uuid provider_id FK; tstzrange slot; appointment_status status }
  care_assignments { uuid id PK; uuid patient_id FK; uuid provider_id FK; text assignment_type }
  encounters { uuid id PK; uuid patient_id FK; uuid provider_id FK; uuid appointment_id FK; encounter_status status }
  diagnoses { uuid id PK; uuid encounter_id FK; text code; text description }
  prescriptions { uuid id PK; uuid encounter_id FK; uuid patient_id FK; uuid provider_id FK; prescription_status status }
  lab_orders { uuid id PK; uuid encounter_id FK; uuid patient_id FK; uuid ordered_by FK; lab_order_status status }
  lab_results { uuid id PK; uuid lab_order_id FK; uuid performed_by FK; text result_value }
  invoices { uuid id PK; uuid patient_id FK; text invoice_number UK; invoice_status status }
  invoice_items { uuid id PK; uuid invoice_id FK; numeric quantity; numeric unit_price }
  consents { uuid id PK; uuid patient_id FK; consent_status status; text consent_type }
  refresh_tokens { uuid id PK; uuid user_id FK; text token_hash UK; timestamptz expires_at }
  audit_logs { uuid id PK; uuid actor_user_id FK; text action; text entity_type; uuid entity_id; uuid request_id }
  waitlist { uuid id PK; uuid patient_id FK; uuid provider_id FK; uuid department_id FK; waitlist_status status }
```
