// Common DTOs
export interface ApiResponseDto<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  details?: unknown;
}
