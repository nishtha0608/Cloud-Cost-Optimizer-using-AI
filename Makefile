.PHONY: up down build logs ps clean pull-model help

## Start all services (builds if needed)
up:
	docker compose up -d --build

## Stop all services
down:
	docker compose down

## Build all images
build:
	docker compose build --no-cache

## View logs (follow)
logs:
	docker compose logs -f

## View logs for a specific service: make log s=backend
log:
	docker compose logs -f $(s)

## Show running containers
ps:
	docker compose ps

## Pull Ollama model manually
pull-model:
	docker compose exec ollama ollama pull llama3.2

## Remove containers, networks, and volumes (DESTRUCTIVE)
clean:
	docker compose down -v --remove-orphans

## Open shell in backend container
shell-backend:
	docker compose exec backend bash

## Open shell in ollama container
shell-ollama:
	docker compose exec ollama sh

## Show available commands
help:
	@grep -E '^##' Makefile | sed 's/## //'
