export type ImportedEventDraft = {
  name: string;
  description: string;
  place: string;
  startsAt: string;
  endsAt: string;
  sourceUrl?: string;
  cover?: File | null;
  coverPreview?: string | null;
};

export type PosterExtraction = {
  title: string | null;
  description: string | null;
  date: string | null;
  start_time: string | null;
  end_time: string | null;
  venue: string | null;
  address: string | null;
  price: string | null;
  organizer: string | null;
  source_url: string | null;
  confidence: number;
  warnings: string[];
};
