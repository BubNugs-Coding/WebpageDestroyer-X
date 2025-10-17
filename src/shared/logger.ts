type LogLevel = 'info' | 'warn' | 'error' | 'debug';

type ConsoleMethod = (...data: unknown[]) => void;

export interface Logger {
  info: ConsoleMethod;
  warn: ConsoleMethod;
  error: ConsoleMethod;
  debug: ConsoleMethod;
}

export function createLogger(namespace: string): Logger {
  const prefix = `[WebSmash:${namespace}]`;

  const bind = (method: LogLevel): ConsoleMethod => {
    const target = console[method] ?? console.log;
    return (...args: unknown[]) => target(prefix, ...args);
  };

  return {
    info: bind('info'),
    warn: bind('warn'),
    error: bind('error'),
    debug: bind('debug')
  };
}

