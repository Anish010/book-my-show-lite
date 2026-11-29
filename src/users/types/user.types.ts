export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  phoneNumber: string;
}

export interface PublicUser extends AuthenticatedUser {
    createdAt: Date;
    updatedAt: Date;
}

export interface UserWithPassword extends PublicUser {
    passwordHash: string;
}
