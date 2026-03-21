import { Response } from "express";
import { ApiResponseDto } from "../dtos/common.dto.js";

function withRequestId<T>(res: Response, body: ApiResponseDto<T>): ApiResponseDto<T> {
  const id = res.locals.requestId;
  return id !== undefined ? { ...body, requestId: id } : body;
}

export class ResponseHelper {
  static success<T>(res: Response, data: T, message?: string, statusCode: number = 200): Response {
    const response = withRequestId(res, {
      success: true,
      data,
      message,
    });
    return res.status(statusCode).json(response);
  }

  static created<T>(res: Response, data: T, message?: string): Response {
    return this.success(res, data, message, 201);
  }
}
