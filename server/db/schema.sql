-- ProTask database schema
-- PostgreSQL 13+ (works unchanged on PGlite for local development)
--
-- Rules that this schema enforces:
--   * dates are real calendar dates, never "days from today"
--   * status and priority are controlled values, checked by the database
--   * every write can be traced through activity_events
--   * permissions are checked on the server (see src/permissions.js)

-- gen_random_uuid() is part of PostgreSQL 13 core, so no extension is
-- needed and the schema runs unchanged on PGlite.

-- =====================================================================
-- Identity
-- =====================================================================

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  password_hash text,                       -- null for accounts that never set one
  name          text NOT NULL,
  display_name  text,
  role_title    text,                       -- "what they do" from onboarding
  field         text,                       -- area of work or study
  organization  text,
  location      text,
  bio           text,
  avatar_color  text NOT NULL DEFAULT '#6647f0',
  avatar_url    text,
  status        text NOT NULL DEFAULT 'offline',
  verified_at   timestamptz,               -- set when the e-mail is confirmed
  onboarding_done boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);

-- Case-insensitive uniqueness without needing the citext extension.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email));
CREATE INDEX IF NOT EXISTS users_created_idx ON users (created_at);

CREATE TABLE IF NOT EXISTS sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   text NOT NULL UNIQUE,       -- sha256 of the cookie value
  user_agent   text,
  ip           text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at   timestamptz
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

-- One row per e-mail action: verification, password reset.
CREATE TABLE IF NOT EXISTS email_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose     text NOT NULL CHECK (purpose IN ('verify', 'reset')),
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_tokens_user_idx ON email_tokens (user_id, purpose);

-- =====================================================================
-- Workspaces, teams, projects
-- =====================================================================

CREATE TABLE IF NOT EXISTS workspaces (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        text NOT NULL DEFAULT 'member'
              CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE IF NOT EXISTS teams (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name         text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS team_members (
  team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (team_id, user_id)
);

CREATE TABLE IF NOT EXISTS projects (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name          text NOT NULL,
  description   text,
  color         text NOT NULL DEFAULT '#6647f0',
  archived_at   timestamptz,
  deleted_at    timestamptz,
  created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS projects_workspace_idx ON projects (workspace_id);

-- The permission matrix lives here. Owner and admin can do anything,
-- member can write, viewer can only read.
CREATE TABLE IF NOT EXISTS project_members (
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       text NOT NULL DEFAULT 'member'
             CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX IF NOT EXISTS project_members_user_idx ON project_members (user_id);

-- =====================================================================
-- Tasks
-- =====================================================================

CREATE TABLE IF NOT EXISTS sprints (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  number     integer NOT NULL,
  name       text,
  starts_on  date NOT NULL,
  ends_on    date NOT NULL,
  committed  integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, number)
);

CREATE TABLE IF NOT EXISTS milestones (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name       text NOT NULL,
  owner_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  starts_on  date,
  due_on     date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id   uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title        text NOT NULL,
  description  text,
  status       text NOT NULL DEFAULT 'todo'
               CHECK (status IN ('todo', 'progress', 'review', 'done')),
  priority     text NOT NULL DEFAULT 'Medium'
               CHECK (priority IN ('High', 'Medium', 'Low')),
  label        text NOT NULL DEFAULT 'Design',
  assignee_id  uuid REFERENCES users(id) ON DELETE SET NULL,
  due_date     date,                        -- a real calendar date
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,                -- set when the status becomes done
  sprint_id    uuid REFERENCES sprints(id) ON DELETE SET NULL,
  milestone_id uuid REFERENCES milestones(id) ON DELETE SET NULL,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  archived_at  timestamptz
);
CREATE INDEX IF NOT EXISTS tasks_project_idx ON tasks (project_id, status);
CREATE INDEX IF NOT EXISTS tasks_assignee_idx ON tasks (assignee_id);
CREATE INDEX IF NOT EXISTS tasks_due_idx ON tasks (due_date);
CREATE INDEX IF NOT EXISTS tasks_sprint_idx ON tasks (sprint_id);
CREATE INDEX IF NOT EXISTS tasks_milestone_idx ON tasks (milestone_id);

CREATE TABLE IF NOT EXISTS task_collaborators (
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, user_id)
);

CREATE TABLE IF NOT EXISTS task_comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id    uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS task_comments_task_idx ON task_comments (task_id, created_at);

-- Board columns are data, not code, so a project can rename or reorder them.
CREATE TABLE IF NOT EXISTS board_columns (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  key        text NOT NULL,                 -- todo | progress | review | done | custom
  name       text NOT NULL,
  position   integer NOT NULL DEFAULT 0,
  colour     text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, key)
);

-- =====================================================================
-- Chat
-- =====================================================================

CREATE TABLE IF NOT EXISTS channels (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id   uuid REFERENCES projects(id) ON DELETE CASCADE,
  name         text NOT NULL,
  description  text,
  is_private   boolean NOT NULL DEFAULT true,
  is_dm        boolean NOT NULL DEFAULT false,
  dm_key       text UNIQUE,                 -- sorted pair of member ids for a DM
  pinned       boolean NOT NULL DEFAULT false,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  archived_at  timestamptz
);
CREATE INDEX IF NOT EXISTS channels_project_idx ON channels (project_id);

CREATE TABLE IF NOT EXISTS channel_members (
  channel_id uuid NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       text NOT NULL,
  parent_id  uuid REFERENCES messages(id) ON DELETE CASCADE,  -- a thread reply
  kind       text NOT NULL DEFAULT 'message'
             CHECK (kind IN ('message', 'post', 'announcement')),
  task_id    uuid REFERENCES tasks(id) ON DELETE SET NULL,     -- "make task"
  file_id    uuid,                                           -- resolved after files
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at  timestamptz
);
CREATE INDEX IF NOT EXISTS messages_channel_idx ON messages (channel_id, created_at);
CREATE INDEX IF NOT EXISTS messages_parent_idx ON messages (parent_id);

CREATE TABLE IF NOT EXISTS reactions (
  message_id uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id, emoji)
);

-- A message assigned to somebody that still needs to become a task.
CREATE TABLE IF NOT EXISTS followups (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  state      text NOT NULL DEFAULT 'open'
             CHECK (state IN ('open', 'triaged', 'done')),
  task_id    uuid REFERENCES tasks(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =====================================================================
-- Planner
-- =====================================================================

CREATE TABLE IF NOT EXISTS planner_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('event', 'task', 'focus')),
  title      text NOT NULL,
  task_id    uuid REFERENCES tasks(id) ON DELETE CASCADE,
  on_date    date NOT NULL,                -- a real calendar date
  starts_at  time,                        -- minutes from midnight
  duration   integer NOT NULL DEFAULT 60,  -- minutes
  repeat_rule text,
  video_link text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS planner_items_user_idx ON planner_items (user_id, on_date);
CREATE INDEX IF NOT EXISTS planner_items_task_idx ON planner_items (task_id);

-- A shared task is a request: the recipient accepts or declines it.
CREATE TABLE IF NOT EXISTS requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id       uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  permission    text NOT NULL DEFAULT 'edit'
                CHECK (permission IN ('edit', 'comment', 'view')),
  proposed_on   date,
  proposed_start integer,
  proposed_duration integer,
  note          text,
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  responded_at  timestamptz
);
CREATE INDEX IF NOT EXISTS requests_recipient_idx ON requests (recipient_id, status);
CREATE INDEX IF NOT EXISTS requests_sender_idx ON requests (sender_id, status);

-- =====================================================================
-- Files
-- =====================================================================

CREATE TABLE IF NOT EXISTS folders (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, name)
);

CREATE TABLE IF NOT EXISTS files (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id   uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  folder_id    uuid REFERENCES folders(id) ON DELETE SET NULL,
  task_id      uuid REFERENCES tasks(id) ON DELETE SET NULL,
  name         text NOT NULL,
  kind         text NOT NULL,              -- image | pdf | sheet | doc | video | fig
  mime_type    text,
  size_bytes   bigint NOT NULL DEFAULT 0,
  storage_key  text,                       -- object storage key
  source       text NOT NULL DEFAULT 'protask'
               CHECK (source IN ('protask', 'drive', 'dropbox')),
  source_ref   text,                      -- id in Drive or Dropbox
  uploaded_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  starred      boolean NOT NULL DEFAULT false,
  trashed_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS files_project_idx ON files (project_id);
CREATE INDEX IF NOT EXISTS files_task_idx ON files (task_id);

CREATE TABLE IF NOT EXISTS file_versions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id    uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  version    integer NOT NULL,
  size_bytes bigint NOT NULL DEFAULT 0,
  storage_key text,
  note       text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS file_versions_file_idx ON file_versions (file_id, version DESC);

-- Per file access level, the same three levels the prototype stores.
CREATE TABLE IF NOT EXISTS file_shares (
  file_id    uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission text NOT NULL DEFAULT 'view'
            CHECK (permission IN ('edit', 'comment', 'view')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (file_id, user_id)
);

-- Drive and Dropbox tokens stay on the server, never in the browser.
CREATE TABLE IF NOT EXISTS connections (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider    text NOT NULL CHECK (provider IN ('drive', 'dropbox')),
  account     text,
  status      text NOT NULL DEFAULT 'connected'
              CHECK (status IN ('connected', 'disconnected')),
  access_token  text,
  refresh_token text,
  expires_at  timestamptz,
  options     jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);

-- =====================================================================
-- Notifications, activity, invites
-- =====================================================================

CREATE TABLE IF NOT EXISTS notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        text NOT NULL,               -- mention | assigned | comment | request | join
  text        text NOT NULL,
  source_id   uuid,                        -- task, message or request
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC);

-- Append-only trail. Written by the server on every change.
CREATE TABLE IF NOT EXISTS activity_events (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES projects(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  type       text NOT NULL,                -- task | status | comment | file | member
  verb       text NOT NULL,
  object     text,
  meta       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_events_project_idx ON activity_events (project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS activity_events_user_idx ON activity_events (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS invites (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email      text NOT NULL,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  role       text NOT NULL DEFAULT 'member'
             CHECK (role IN ('admin', 'member', 'viewer')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS invites_project_idx ON invites (project_id);

-- =====================================================================
-- Reports
-- =====================================================================

CREATE TABLE IF NOT EXISTS sprint_scope_changes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sprint_id  uuid NOT NULL REFERENCES sprints(id) ON DELETE CASCADE,
  type       text NOT NULL CHECK (type IN ('added', 'removed', 'moved')),
  count      integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS report_schedules (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  report      text NOT NULL,
  frequency   text NOT NULL DEFAULT 'weekly',
  format      text NOT NULL DEFAULT 'pdf',
  recipients  text[] NOT NULL DEFAULT '{}',
  send_at     time NOT NULL DEFAULT '09:00',
  send_day    smallint NOT NULL DEFAULT 1,   -- 1 = Monday
  next_run_at timestamptz,
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS report_links (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id     uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  token          text NOT NULL UNIQUE,
  allow_comments boolean NOT NULL DEFAULT false,
  expires_at     timestamptz,
  created_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- =====================================================================
-- Per-user preferences, kept server side so they follow the account
-- =====================================================================

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id      uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  language     text NOT NULL DEFAULT 'en',
  theme        text NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'system')),
  week_start   smallint NOT NULL DEFAULT 1,   -- 1 = Monday, 0 = Sunday
  work_start   time NOT NULL DEFAULT '09:00',
  work_end     time NOT NULL DEFAULT '17:00',
  work_days    smallint[] NOT NULL DEFAULT '{1,2,3,4,5}',
  density      text NOT NULL DEFAULT 'comfortable',
  notifications jsonb NOT NULL DEFAULT '{}'::jsonb,
  digest       jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
