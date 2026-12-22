export type Row = { label: string; value: number; ours?: boolean; result?: string };
export type Shot = { src: string; alt: string; caption: string };
export type Figure = { images?: Shot[] } & (
  | { type: "bars" | "steps"; caption: string; rows: Row[] }
  | { type: "scale"; caption: string; min: number; max: number; rows: Row[] }
  | { type: "metrics"; caption: string; total: number; rows: Row[] }
  | { type: "image"; caption: string; src: string; href: string; alt: string }
  | { type: "lora"; caption: string }
  | { type: "network"; caption: string; rows: Row[] }
);

export type ProjectText = {
  kind: "research" | "project";
  title: string;
  context: string;
  summary: string;
  points: string[];
  stack: string[];
  hidden: boolean;
};
export type Project = ProjectText & { id: number; figure: Figure | null };
export type Message = { id: number; name: string; email: string; text: string; read: boolean; created: string };

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: { "x-portfolio": "1", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = typeof data?.detail === "string" ? data.detail : null;
    throw new ApiError(detail ?? (res.status === 422 ? "Check the details you entered and try again." : "The server had a problem. Try again in a minute."), res.status);
  }
  return data as T;
}

/** True in the GitHub Pages version, which has no server behind it. */
export const STATIC = import.meta.env.MODE === "pages";

/** The address of a file in `public`, wherever the site is hosted. */
export const file = (path: string) => import.meta.env.BASE_URL + path.replace(/^\//, "");

export async function loadProjects(): Promise<Project[]> {
  if (import.meta.env.MODE !== "pages") return api<Project[]>("projects");
  const { default: list } = await import("../../backend/app/projects.json");
  return (list as unknown as Omit<Project, "id" | "hidden">[]).map((p, id) => ({ ...p, id, hidden: false }));
}
