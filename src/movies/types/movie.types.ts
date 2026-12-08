export interface Movie {
    id: string;

    title: string;
    durationMin: number;

    originalTitle: string | null;
    overview: string | null;
    tagline: string | null;

    releaseDate: string | null;
    originalLanguage: string | null;

    genres: string[];

    posterImageUrl: string | null;
    backdropImageUrl: string | null;

    hasPosterImage: boolean;
    hasBackdropImage: boolean;

    trailerUrl: string | null;

    voteAverage: number | null;
    voteCount: number;

    adult: boolean;
    certification: string | null;

    isActive: boolean;
    isSchedulable: boolean;

    scheduleWeight: number;

    createdAt: Date;
    updatedAt: Date;
}