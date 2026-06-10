export class AppError extends Error {
  public statusCode: number;
  public errorCode: number;

  constructor(statusCode: number, message: string, code?: number) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = code ?? statusCode;
    this.name = 'AppError';
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, code?: number) {
    super(400, message, code);
    this.name = 'ValidationError';
    Object.setPrototypeOf(this, ValidationError.prototype);
  }
}

export class AuthenticationError extends AppError {
  constructor(message: string = '未授权访问', code?: number) {
    super(401, message, code);
    this.name = 'AuthenticationError';
    Object.setPrototypeOf(this, AuthenticationError.prototype);
  }
}

export class AuthorizationError extends AppError {
  constructor(message: string = '权限不足', code?: number) {
    super(403, message, code);
    this.name = 'AuthorizationError';
    Object.setPrototypeOf(this, AuthorizationError.prototype);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = '资源不存在', code?: number) {
    super(404, message, code);
    this.name = 'NotFoundError';
    Object.setPrototypeOf(this, NotFoundError.prototype);
  }
}

export class ConflictError extends AppError {
  constructor(message: string = '资源冲突', code?: number) {
    super(409, message, code);
    this.name = 'ConflictError';
    Object.setPrototypeOf(this, ConflictError.prototype);
  }
}

export class BusinessError extends AppError {
  constructor(message: string, code?: number) {
    super(422, message, code);
    this.name = 'BusinessError';
    Object.setPrototypeOf(this, BusinessError.prototype);
  }
}
