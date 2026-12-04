import { authService } from "@/services/authService";

export const API_BASE_URL = "http://localhost:8080";

export interface ApiClientResult<T> {
  data?: T;
  error?: string;
  code?: string;
  status?: number;
}

function getErrorDetails(payload: unknown, status: number): { error: string; code?: string } {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "object" &&
    payload.error !== null
  ) {
    const error = payload.error;
    const message =
      "message" in error && typeof error.message === "string"
        ? error.message
        : `Erro na requisição: ${status}`;
    const code = "code" in error && typeof error.code === "string" ? error.code : undefined;
    return { error: message, code };
  }

  return { error: `Erro na requisição: ${status}` };
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  tokenRequired = false,
): Promise<ApiClientResult<T>> {
  const hasBody = body !== undefined && !["GET", "HEAD"].includes(method.toUpperCase());
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (hasBody) {
    headers["Content-Type"] = "application/json";
  }

  if (tokenRequired) {
    const accessToken = authService.getAccessToken();
    if (!accessToken) {
      return { error: "Não autenticado" };
    }
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const options: RequestInit = {
    method,
    headers,
  };

  if (hasBody) {
    options.body = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/${path}`, options);
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : String(err) };
  }

  if (response.status === 204) {
    return response.ok ? { status: response.status } : getErrorDetails(undefined, response.status);
  }

  const responseText = await response.text();
  let payload: unknown;
  if (responseText) {
    try {
      payload = JSON.parse(responseText) as unknown;
    } catch {
      if (response.ok) {
        return { error: "Resposta inválida da API", status: response.status };
      }
    }
  }

  if (!response.ok) {
    return { ...getErrorDetails(payload, response.status), status: response.status };
  }

  return { data: payload as T, status: response.status };
}

export const ApiClient = {
  get<T = unknown>(path: string, body?: unknown, tokenRequired = false) {
    return request<T>("GET", path, body, tokenRequired);
  },

  post<T = unknown>(path: string, body?: unknown, tokenRequired = false) {
    return request<T>("POST", path, body, tokenRequired);
  },

  put<T = unknown>(path: string, body?: unknown, tokenRequired = false) {
    return request<T>("PUT", path, body, tokenRequired);
  },

  delete<T = unknown>(path: string, tokenRequired = false) {
    return request<T>("DELETE", path, undefined, tokenRequired);
  },
};
