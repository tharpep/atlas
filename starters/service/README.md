# Service starter

A Copier template for a FastAPI service on Postgres, deployed to the homelab by a self-hosted
runner. It holds the parts every new service re-copied by hand: the app factory and lifespan,
settings, the asyncpg pool, migrations, API-key auth, the pooled HTTP client, `/health`, logging,
Sentry, CORS, CI and the deploy workflow with its rollback.

```sh
pip install "copier>=9,<10"
copier copy path/to/atlas/starters/service ./my-service
```

Pass `--defaults` to take every default, or `-d name=value` to set an answer. Copier cannot
update a project from this folder, because the template is a subfolder of the Atlas repository.
To take a template change, copy into a scratch folder and diff.

## Questions

| Answer | Default | Used for |
|---|---|---|
| `project_name` | `example-service` | Package name, title and the defaults below. |
| `package_description` | `An example FastAPI service on the homelab.` | `pyproject.toml`, the OpenAPI description and the README. |
| `port` | `8000` | The deploy health check and the README's run command. |
| `migration_table` | `<project_name>_schema_migrations` | The table that records applied migrations. |
| `migration_lock_key` | A number derived from `project_name` | The Postgres advisory lock the migration runner takes. |
| `runner_label` | `<project_name>` | The self-hosted runner label in the deploy workflow. |
| `unit_name` | `<project_name>` | The systemd unit the deploy restarts. |
| `health_path` | `/health` | The route the app serves and the deploy health check calls. |
| `test_database_fixture` | no | A pytest fixture on a real Postgres, and a Postgres service in CI. |
| `rate_limiting` | no | slowapi, wired into the app. |
| `cursor_pagination` | no | Keyset pagination helpers, used by the example route. |
| `service_client` | no | `call_upstream()`, an HTTP client that retries while the upstream restarts. |

Sources are `.jinja` files in `template/`. Variables use `[[ name ]]` and blocks use
`{% if %}`, so GitHub's `${{ }}` passes through untouched.
