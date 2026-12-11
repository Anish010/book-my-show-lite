export interface Screen {
    id: string;
    screenNumber: number;
    name: string;
    firstShowTime: string;
    lastShowStartTime: string;
    timezone: string;
    isActive: boolean;
    createdAt: Date;
  }