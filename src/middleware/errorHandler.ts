import { Request, Response, NextFunction } from 'express';
import {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  BusinessError,
} from '../utils/errors';
import { error } from '../utils/response';

const isProduction = process.env.NODE_ENV === 'production';

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!isProduction) {
    console.error(err.stack || err);
  }

  let statusCode: number = 500;
  let message: string = '服务器内部错误';
  let errorCode: number = 500;

  if (err instanceof ValidationError) {
    statusCode = 400;
    message = err.message;
    errorCode = err.errorCode;
  } else if (err instanceof AuthenticationError) {
    statusCode = 401;
    message = err.message;
    errorCode = err.errorCode;
  } else if (err instanceof AuthorizationError) {
    statusCode = 403;
    message = err.message;
    errorCode = err.errorCode;
  } else if (err instanceof NotFoundError) {
    statusCode = 404;
    message = err.message;
    errorCode = err.errorCode;
  } else if (err instanceof ConflictError) {
    statusCode = 409;
    message = err.message;
    errorCode = err.errorCode;
  } else if (err instanceof BusinessError) {
    statusCode = 422;
    message = err.message;
    errorCode = err.errorCode;
  } else if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    errorCode = err.errorCode;
  }

  res.status(statusCode).json(error(message, errorCode));
}

export default errorHandler;
