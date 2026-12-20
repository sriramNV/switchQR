export class WorkspaceConflictError extends Error {
  constructor() {
    super('The workspace changed since this form was loaded.');
    this.name = 'WorkspaceConflictError';
  }
}
