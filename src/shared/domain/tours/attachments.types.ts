export type AttachmentKind = "pax_photo" | "voucher_photo";

/** { "<guide_id>": ["url1", "url2"] } */
export type PhotosByGuide = Record<string, string[]>;

export interface TourPhotos {
  pax: PhotosByGuide;
  voucher: PhotosByGuide;
}

export interface TourAttachmentsData extends TourPhotos {
  completedAt: string | null;
}

export interface Viewer {
  guideId: string | null;
  isAdmin: boolean;
}

export interface TourGuide {
  slot: "lead" | "backup1" | "backup2" | "backup3";
  id: string;
  name: string;
}
