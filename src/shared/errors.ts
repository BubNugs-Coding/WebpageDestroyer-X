export interface SerializedError {
  message: string;
  stack?: string;
}

export function serializeError(error: unknown): SerializedError {
  if (error instanceof Error) {
    return {
      message: error.message,
      stack: error.stack ?? undefined
    };
  }

  return {
    message: String(error)
  };
}

