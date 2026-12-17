# Делегирование разработки локальной ИИ на другом ПК

Пошаговая настройка с нуля: два компьютера, общий Git, локальная модель на «рабочей станции ИИ», SSH к VPS для проверок (опционально) и деплой с «главного» ПК.

---

## 1. Роли и схема

| Роль | Машина | Задачи |
|------|--------|--------|
| **Ведущий разработчик** | Ваш основной ПК (Windows) | Постановка задач, ревью, merge, деплой на прод |
| **ИИ-исполнитель** | Второй ПК (Windows/Linux) | Клон репо, правки кода по ТЗ, `lint`/`test`, push ветки |
| **Прод** | VPS (Linux) | `git pull`, `npm ci`, `build`, `pm2` — см. `docs/deploy.md` |

```mermaid
flowchart LR
  Lead[Главный ПК + Cursor]
  Worker[ПК с локальной ИИ]
  Git[(Git remote)]
  VPS[VPS doorpoint]

  Lead -->|ветка + ТЗ| Git
  Worker -->|clone / commit / push| Git
  Lead -->|review merge| Git
  Lead -->|ssh deploy.ps1| VPS
  Worker -.->|только при необходимости| VPS
```

**Рекомендация:** деплой и продакшен-SSH — только с главного ПК. ИИ-ПК работает с кодом и локальной PostgreSQL, без прод-секретов.

---

## 2. Подготовка Git (один раз)

### 2.1. Remote и ветки

На обоих ПК:

```powershell
git clone <URL-репозитория> G:\dev\cursor\test_nextjs
cd G:\dev\cursor\test_nextjs
git checkout main
git pull
```

Договорённости:

- `main` — только через merge после ревью.
- Задачи ИИ — ветки `ai/<краткое-имя-задачи>` или `feature/<имя>`.
- Один коммит или серия логичных коммитов с понятными сообщениями на русском или английском.

### 2.2. Синхронизация задач

Минимальный вариант без лишних сервисов:

1. В корне или в `docs/tasks/` файл `TASK-current.md` (в git или в общей папке Syncthing/Nextcloud).
2. Либо issue в GitHub/GitLab — ИИ получает номер issue и читает описание.

Шаблон задачи — в конце этого документа.

---

## 3. ПК с локальной ИИ: софт

### 3.1. Базовый стек

| Компонент | Версия |
|-----------|--------|
| Node.js | 20 LTS |
| Git | актуальный |
| PostgreSQL | 16 (локально или Docker) |
| GPU-драйвер + CUDA/ROCm | по видеокарте (ускоряет инференс) |

Клонируйте тот же репозиторий, скопируйте **локальный** `.env` (не с прода):

```powershell
copy .env.example .env
# DATABASE_URL на локальную БД
npm install
npm run db:init
npm run dev
```

Проверка: http://localhost:3000

### 3.2. Запуск локальной модели

**Вариант A — Ollama (проще всего)**

1. Установите [Ollama](https://ollama.com).
2. Модели с упором на код (выберите по VRAM):
   - 8–12 GB: `qwen2.5-coder:7b`, `deepseek-coder-v2:lite`
   - 16–24 GB: `qwen2.5-coder:14b`, `deepseek-coder-v2:16b`
   - 32+ GB: `qwen2.5-coder:32b`, `deepseek-r1:32b` (медленнее, лучше рассуждает)

```bash
ollama pull qwen2.5-coder:14b
ollama serve   # обычно уже как служба
```

API: `http://localhost:11434/v1` (OpenAI-совместимый).

**Вариант B — LM Studio / llama.cpp**

Подходит, если нужен GUI и ручной выбор квантизации. Включите «Local Server» и запомните порт (часто `1234/v1`).

**Вариант C — удалённый доступ к модели с главного ПК**

Если ИИ-ПК в локальной сети, можно открыть Ollama только для LAN (firewall!) и дергать API с главного ПК; для **исполнителя** удобнее всё же агент на том же ПК, где крутится модель.

### 3.3. Агент, который пишет код в файлы

Локальная модель сама по себе только чат. Нужен **coding agent**:

| Инструмент | Назначение |
|------------|------------|
| [Aider](https://aider.chat) | CLI: правит файлы, git, хорошо стыкуется с Ollama |
| Continue (расширение VS Code) | Автодополнение + чат с контекстом репо |
| OpenHands / SWE-agent | Тяжёлее, для экспериментов |

**Пример: Aider + Ollama на ИИ-ПК**

```powershell
pip install aider-install
aider-install

cd G:\dev\cursor\test_nextjs
$env:OLLAMA_API_BASE="http://127.0.0.1:11434"
aider --model ollama/qwen2.5-coder:14b --read docs/LOCAL_AI_AGENT.md --read AGENTS.md --read docs/DEVELOPER_GUIDE.md
```

В начале сессии вставьте текст задачи из `TASK-current.md`.

**Пример: Continue + Ollama**

В `~/.continue/config.yaml` (пути по документации Continue):

```yaml
models:
  - name: Qwen Coder 14B
    provider: ollama
    model: qwen2.5-coder:14b
context:
  - provider: file
    include:
      - docs/LOCAL_AI_AGENT.md
      - AGENTS.md
      - docs/DEVELOPER_GUIDE.md
```

---

## 4. SSH: подключение к VPS с нуля (Windows)

Проект уже деплоится через `scripts/deploy.ps1` и SSH. Ниже — полная первичная настройка.

### 4.1. Ключ SSH (главный ПК)

PowerShell:

```powershell
# Если ключа ещё нет:
ssh-keygen -t ed25519 -C "denis@doorpoint-deploy" -f $env:USERPROFILE\.ssh\id_ed25519

# Показать публичный ключ:
Get-Content $env:USERPROFILE\.ssh\id_ed25519.pub
```

### 4.2. Установка ключа на VPS

Подставьте пользователя и IP (как в `scripts/deploy.config.ps1.example`):

```powershell
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh root@ВАШ_IP "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

Первый раз войдёте по паролю root.

Проверка:

```powershell
ssh root@ВАШ_IP "hostname && whoami"
```

### 4.3. Файл `~/.ssh/config` (удобный алиас)

Файл: `C:\Users\<вы>\.ssh\config`

```
Host doorpoint
    HostName ВАШ_IP
    User root
    IdentityFile ~/.ssh/id_ed25519
    IdentitiesOnly yes
```

Дальше:

```powershell
ssh doorpoint
```

В `scripts/deploy.config.ps1` можно задать `SshHost = "doorpoint"`.

### 4.4. Что делать на VPS после первого входа

Типичная структура проекта (из примера конфига):

```bash
cd /var/www/doorpoint/doorpoint_nextjs
git status
pm2 list
pm2 logs doorpoint_nextjs --lines 50
```

Ручной деплой (если без PowerShell):

```bash
cd /var/www/doorpoint/doorpoint_nextjs
git pull origin main
npm ci
npm run build
pm2 restart doorpoint_nextjs
```

Подробнее: `docs/deploy.md`, `docs/vps-nginx-admin-deploy.md`.

### 4.5. SSH для ИИ-ПК (необязательно)

Если второму ПК нужен только **read-only** доступ (логи, health):

1. Отдельный ключ `id_ed25519_ai`.
2. На VPS в `~/.ssh/authorized_keys` — с **ограничениями** (пример):

```
command="/usr/local/bin/ai-readonly.sh",no-port-forwarding,no-X11-forwarding ssh-ed25519 AAAA... ai-worker
```

Скрипт `ai-readonly.sh` разрешает только `pm2 logs`, `curl localhost:3000/api/health` и т.п.

**Не давайте** ИИ-ПК ключ с полным root, если агент может выполнять shell без контроля.

### 4.6. Копирование файлов scp/sftp

```powershell
# Лог с сервера
scp doorpoint:/var/www/doorpoint/doorpoint_nextjs/logs/app.log .\tmp\

# Локальный файл на сервер (осторожно!)
scp .\file.txt doorpoint:/tmp/
```

---

## 5. Рабочий процесс «задача → прод»

### 5.1. Ведущий (главный ПК)

1. Создать ветку и ТЗ:

   ```powershell
   git checkout main
   git pull
   git checkout -b ai/fix-catalog-chips
   git push -u origin ai/fix-catalog-chips
   ```

2. Заполнить `docs/tasks/TASK-current.md` (шаблон ниже).
3. Сообщить ИИ-ПК: ветка + «прочитай TASK-current.md».
4. После push с ИИ-ПК — ревью в Cursor, `npm test`, при необходимости `npm run test:e2e`.
5. Merge в `main`, деплой:

   ```powershell
   npm run deploy -- -Message "описание"
   # или только сервер:
   .\scripts\deploy.ps1 -RemoteOnly
   ```

### 5.2. ИИ-исполнитель (второй ПК)

1. `git fetch && git checkout ai/...`
2. Открыть агента (Aider/Continue) с контекстом `docs/LOCAL_AI_AGENT.md`.
3. Выполнить ТЗ минимальным diff.
4. Обязательно:

   ```powershell
   npm run lint
   npm test
   npm run build
   ```

5. `git add`, `git commit`, `git push`.
6. Краткий отчёт в TASK или в чат: что изменено, как проверить.

### 5.3. Что не поручать локальной ИИ без присмотра

- Прод `.env`, ротация секретов, правки nginx на VPS
- `npm run db:init` на проде (уничтожает данные)
- Массовый рефакторинг и обновление major-зависимостей
- Платёжки, OAuth, договоры (docxtemplater) — только с ревью человека

---

## 6. Сеть: доступ ИИ-ПК к репозиторию

- **GitHub/GitLab:** deploy key (read/write) или личный токен на ИИ-ПК.
- **Только LAN:** bare-repo на главном ПК — редко, проще облачный remote.

Если модель не должна «слить» код наружу — отключите на ИИ-ПК сомнительные MCP и плагины с облачной отправкой контекста; используйте офлайн-Ollama.

---

## 7. Устранение неполадок

| Симптом | Действие |
|---------|----------|
| SSH: Permission denied | Права `700` на `~/.ssh`, `600` на `authorized_keys`, верный ключ в config |
| SSH: Connection timed out | Firewall VPS (порт 22), IP вашего провайдера |
| `npm run build` падает на ИИ-ПК | Сравнить версию Node с CI (20+), `npm ci` |
| ИИ ломает Next.js API | Напомнить: читать `node_modules/next/dist/docs/`, `AGENTS.md` |
| Долго генерирует | Меньшая модель для мелких правок; 14B — для фич |

---

## 8. Шаблон `docs/tasks/TASK-current.md`

```markdown
# Задача: <краткое название>

- **Ветка:** ai/<имя>
- **Приоритет:** низкий | средний | высокий
- **Статус:** todo | in progress | review | done

## Цель

Одним абзацем — зачем это пользователю/бизнесу.

## Критерии готовности

- [ ] ...
- [ ] `npm run lint` без ошибок
- [ ] `npm test` зелёный
- [ ] `npm run build` успешен

## Контекст

- Файлы: `src/...`
- Не трогать: ...

## Ограничения

- Минимальный diff, без переименования всего модуля
- Без коммита `.env`, `public/uploads/`, `deploy.config.ps1`

## Как проверить вручную

1. `npm run dev`
2. Открыть URL ...
```

---

## 9. Связанные документы в репозитории

| Документ | Для кого |
|----------|----------|
| `docs/LOCAL_AI_AGENT.md` | Системный контекст для локальной ИИ |
| `docs/DEVELOPER_GUIDE.md` | Архитектура проекта |
| `docs/deploy.md` | Деплой и SSH кратко |
| `AGENTS.md` | Правило про Next.js 16 |
| `scripts/deploy.config.ps1.example` | Параметры VPS |

---

*При смене IP, пути на VPS или имени pm2 обновите `scripts/deploy.config.ps1` (локально) и этот гайд.*