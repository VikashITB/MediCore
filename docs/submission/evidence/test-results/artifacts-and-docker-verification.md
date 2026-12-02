# Artifact and Docker verification evidence

Status: executed in the current verification session.

Commands and results:

```powershell
docker compose config --quiet
docker compose build fhir-mock api
node -e "JSON.parse(require('fs').readFileSync('docs/api/postman-collection.json','utf8'))"
python -c "import yaml; yaml.safe_load(open('docs/api/openapi.yaml'))"
git diff --check
```

- Docker Compose configuration: passed.
- API and local FHIR mock image builds: passed.
- Postman collection JSON validation: passed.
- OpenAPI YAML parsing: passed.
- Git whitespace check: passed.
- A direct local FHIR mock health/PUT/GET check was performed; the mock returned health OK and returned the synchronized Patient resource.
- A Docker Compose service-status screenshot and full-stack runtime screenshot still require manual capture if desired; no container dashboard screenshot is fabricated here.
