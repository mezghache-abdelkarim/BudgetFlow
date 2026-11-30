SHELL := /bin/sh
DC = docker compose
TC = docker compose -f compose.test.yml
TOOL = $(DC) run --rm --no-deps tooling
.PHONY: help setup up down build restart logs ps migrate seed seed-test reset-db test-build test test-api test-e2e lint typecheck check clean
help: ## List available commands
	@awk 'BEGIN {FS=":.*## "} /^[a-z0-9-]+:.*## / {printf "%-14s %s\n", $$1, $$2}' $(MAKEFILE_LIST)
setup: ## Generate local secrets, build, migrate and start
	docker run --rm --user "$(shell id -u):$(shell id -g)" -v "$(CURDIR):/workspace" -w /workspace node:22-bookworm-slim node scripts/setup.mjs
	$(MAKE) build
	$(MAKE) up
up: ## Start application and managed database
	$(DC) up -d --wait app
down: ## Stop services while retaining data
	$(DC) down
build: ## Build application and tooling images
	$(DC) build app tooling migrate
restart: ## Restart application
	$(DC) restart app
logs: ## Follow application logs
	$(DC) logs -f app migrate
ps: ## Show service status
	$(DC) ps
migrate: ## Apply committed migrations
	$(DC) up -d --wait db
	$(DC) run --rm migrate
seed: ## Load idempotent development demonstration data
	$(TOOL) npm run seed
seed-test: ## Start isolated test database and load deterministic fixtures
	$(TC) build fixtures
	$(TC) up -d --wait db-test
	$(TC) run --rm fixtures
reset-db: ## Reset managed development database (type RESET to confirm)
	@printf 'Type RESET to erase the managed development database: '; read reply; test "$$reply" = RESET
	$(TOOL) sh -c 'node scripts/guard-db.mjs development && npx prisma migrate reset --force --skip-seed'
test-build:
	$(TC) build fixtures app-test
test: test-build ## Run API and browser tests
	$(TC) down
	$(TC) run --rm playwright
test-api: test-build ## Run API tests against isolated PostgreSQL
	$(TC) down
	$(TC) run --rm playwright sh -c 'npm ci && npx prisma generate && npm run test:api'
test-e2e: test-build ## Run browser tests against isolated PostgreSQL
	$(TC) down
	$(TC) run --rm playwright sh -c 'npm ci && npx prisma generate && npm run test:e2e'
lint: ## Lint application and tests
	$(TOOL) npm run lint
typecheck: ## Generate Prisma client and validate TypeScript
	$(TOOL) sh -c 'npx prisma generate && npm run typecheck'
check: ## Run all quality gates, production build, and isolated tests
	$(MAKE) lint
	$(MAKE) typecheck
	$(TOOL) npx prisma validate
	$(MAKE) build
	$(MAKE) seed-test
	$(MAKE) test
clean: ## Remove generated reports and stopped test stack; retain demo data
	$(TC) down
	docker run --rm -v "$(CURDIR):/workspace" -w /workspace node:22-bookworm-slim node -e "for (const p of ['playwright-report','test-results']) require('fs').rmSync(p,{recursive:true,force:true})"
