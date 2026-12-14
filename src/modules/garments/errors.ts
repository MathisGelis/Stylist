export class NotFoundError extends Error {
  constructor(message = "Introuvable.") { super(message); }
}
export class ForbiddenError extends Error {
  constructor(message = "Action non autorisée.") { super(message); }
}
