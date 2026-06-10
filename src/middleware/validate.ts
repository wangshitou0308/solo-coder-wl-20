import { Request, Response, NextFunction } from 'express';
import { plainToInstance } from 'class-transformer';
import { validate, ValidationError as ClassValidatorError } from 'class-validator';
import { ValidationError } from '../utils/errors';

export function validateDto<T extends object>(dtoClass: new () => T) {
  return async function (req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const dtoInstance = plainToInstance(dtoClass, req.body);
      const errors: ClassValidatorError[] = await validate(dtoInstance as any, {
        whitelist: true,
        forbidNonWhitelisted: true,
      });

      if (errors.length > 0) {
        const errorMessages = extractErrorMessages(errors);
        throw new ValidationError(errorMessages.join('; '));
      }

      req.body = dtoInstance;
      next();
    } catch (err) {
      if (err instanceof ValidationError) {
        throw err;
      }
      throw new ValidationError('请求参数格式错误');
    }
  };
}

function extractErrorMessages(errors: ClassValidatorError[]): string[] {
  const messages: string[] = [];
  for (const error of errors) {
    if (error.constraints) {
      messages.push(...Object.values(error.constraints));
    }
    if (error.children && error.children.length > 0) {
      const childMessages = extractErrorMessages(error.children);
      messages.push(...childMessages);
    }
  }
  return messages;
}

export default validateDto;
