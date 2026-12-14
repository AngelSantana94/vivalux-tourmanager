export interface PickerGuide {
  id: string;
  name: string;
  email: string | null;
  city?: string | null;
  languages?: string[] | null;
}

export const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
