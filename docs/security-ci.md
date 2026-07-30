# Автоматические проверки безопасности (CI)

Запускаются на каждый PR и push в `main`, а также вручную (`workflow_dispatch`).
Workflow: `.github/workflows/security.yml`.

## Что проверяется

### 1. Статический аудит миграций — `bun run security:migrations`
- каждая новая таблица в `public` имеет `GRANT`;
- включён `ROW LEVEL SECURITY`;
- есть хотя бы одна политика;
- нет политик `USING (true)` / `WITH CHECK (true)` на чтение;
- нет `GRANT ALL TO public/anon` и прав записи для `anon`;
- `SECURITY DEFINER` функции фиксируют `search_path`;
- нет изменений системных схем (`auth`, `storage`, `realtime`, `vault`) и `ALTER DATABASE`.

### 2. Аудит клиентского кода — `bun run security:secrets`
- нет ссылок на service role key / `LOVABLE_API_KEY` вне серверных модулей;
- нет статического импорта admin-клиента в клиентские файлы.

### 3. Живая проверка базы — `bun run security:db`
Требует `DATABASE_URL` (секрет `SUPABASE_DB_URL` в GitHub) и `psql`. Без него шаг пропускается.
- таблицы `public` без RLS;
- таблицы с RLS, но без политик;
- политики чтения `USING (true)`;
- права записи у роли `anon`;
- `SECURITY DEFINER` функции в `public`, доступные `authenticated`/`anon`;
- `SECURITY DEFINER` функции без `search_path`.

### 4. Зависимости
`bun audit --audit-level=high`.

## Локальный запуск

```bash
bun run security        # статические проверки
bun run security:db     # живая проверка (нужен DATABASE_URL)
```

## Allowlist

Осознанные исключения фиксируются в `scripts/security/allowlist.json`
(поля `policies` и `systemObjects`) с обязательным полем `reason` и датой ревью.
Сейчас там: открытый каталог профилей для авторизованных (координаты закрыты column-level REVOKE)
и стандартный Supabase-триггер `on_auth_user_created`.
