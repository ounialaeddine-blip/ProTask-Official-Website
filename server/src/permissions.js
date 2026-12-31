// The permission matrix.
//
// The prototype stored "Can edit / Can comment / View only" but never
// checked them. Every write goes through this file now.
//
//   owner  -> everything, including deleting the project
//   admin  -> everything except deleting the project
//   member -> create and edit, cannot manage members
//   viewer -> read only
//
// File permissions are finer and live on file_shares:
//   edit | comment | view

import { one } from './db.js';

export const ROLES = ['owner', 'admin', 'member', 'viewer'];

const RANK = { viewer: 1, member: 2, admin: 3, owner: 4 };

export function roleAtLeast(role, minimum) {
  return (RANK[role] || 0) >= (RANK[minimum] || 0);
}

// What each role may do. Used by the settings screen and the API.
export const MATRIX = {
  owner:  ['read', 'write', 'comment', 'manage_members', 'manage_columns', 'delete_project', 'share'],
  admin:  ['read', 'write', 'comment', 'manage_members', 'manage_columns', 'share'],
  member: ['read', 'write', 'comment', 'share'],
  viewer: ['read']
};

export function can(role, action) {
  return (MATRIX[role] || []).includes(action);
}

// The role a user holds on a project, or null if they are not a member.
export async function roleFor(userId, projectId) {
  const row = await one(
    'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
    [projectId, userId]
  );
  return row ? row.role : null;
}

// A task can only be given to someone who belongs to its project.
export async function requireAssignee(userId, projectId) {
  if (!userId) return;
  if (await roleFor(userId, projectId)) return;
  const err = new Error('That person is not a member of this project.');
  err.status = 400;
  err.code = 'assignee_not_member';
  throw err;
}

// The role a user holds on a workspace, used as a fallback for the
// projects they have not joined yet.
export async function workspaceRoleFor(userId, workspaceId) {
  const row = await one(
    'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
    [workspaceId, userId]
  );
  return row ? row.role : null;
}

// Returns the role, or throws an ApiError with the right status.
export async function requireProjectRole(userId, projectId, action) {
  const role = await roleFor(userId, projectId);
  if (!role) {
    const err = new Error('You do not have access to this project.');
    err.status = 403;
    err.code = 'forbidden';
    throw err;
  }
  if (!can(role, action)) {
    const err = new Error(`Your role in this project (${role}) cannot ${action.replace('_', ' ')}.`);
    err.status = 403;
    err.code = 'insufficient_role';
    throw err;
  }
  return role;
}

// The permission a user holds on one file: the share row wins, then the
// project role, then the file owner.
export async function filePermission(userId, file) {
  const share = await one(
    'SELECT permission FROM file_shares WHERE file_id = $1 AND user_id = $2',
    [file.id, userId]
  );
  if (share) return share.permission;

  const role = await roleFor(userId, file.project_id);
  if (!role) return null;
  if (role === 'owner' || role === 'admin') return 'edit';
  if (role === 'member') return 'comment';

  const owner = await one('SELECT uploaded_by FROM files WHERE id = $1', [file.id]);
  if (owner && owner.uploaded_by === userId) return 'edit';
  return 'view';
}

export function fileCan(permission, action) {
  if (!permission) return false;
  if (permission === 'edit') return true;
  if (permission === 'comment') return action === 'read' || action === 'comment';
  return action === 'read';
}
