import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import type { QueryResultRow } from 'pg';

import { DatabaseService } from '../database/database.service';

import {
    PublicUser,
    UserWithPassword,
} from './types/user.types';

import { UserRole } from './types/user-role.enum';


// Database result without password hash
interface PublicUserRow extends QueryResultRow {
    id: string;
    name: string;
    email: string;
    phoneNumber: string;
    role: UserRole;
    createdAt: Date;
    updatedAt: Date;
}


// Database result with password hash
interface UserRow extends PublicUserRow {
    passwordHash: string;
}


interface CreateUserData {
    name: string;
    email: string;
    phoneNumber: string;
    passwordHash: string;
}


interface UpdateProfileData {
    name?: string;
    phoneNumber?: string;
}


function isUniqueViolation(
    error: unknown,
): error is { code: string; constraint?: string } {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: string }).code === '23505'
    );
}


@Injectable()
export class UsersService {

    constructor(
        private readonly databaseService: DatabaseService,
    ) {}


    // Create user
    async create(data: CreateUserData): Promise<PublicUser> {

        try {

            const result = await this.databaseService.query<PublicUserRow>(
                `
                INSERT INTO users (
                    name,
                    email,
                    phone_number,
                    password_hash
                )
                VALUES ($1, $2, $3, $4)

                RETURNING
                    id,
                    name,
                    email,
                    phone_number AS "phoneNumber",
                    role,
                    created_at AS "createdAt",
                    updated_at AS "updatedAt"
                `,
                [
                    data.name,
                    data.email,
                    data.phoneNumber,
                    data.passwordHash,
                ],
            );

            return this.toPublicUser(result.rows[0]);

        } catch (error) {

            this.handleDatabaseError(error);

        }
    }


    // Find user by exact email
    async findByEmail(
        email: string,
    ): Promise<UserWithPassword | null> {

        const result = await this.databaseService.query<UserRow>(
            `
            SELECT
                id,
                name,
                email,
                phone_number AS "phoneNumber",
                password_hash AS "passwordHash",
                role,
                created_at AS "createdAt",
                updated_at AS "updatedAt"

            FROM users
            WHERE email = $1
            LIMIT 1
            `,
            [email],
        );

        return result.rows[0] ?? null;
    }


    // Find user by ID without password hash
    async findById(
        id: string,
    ): Promise<PublicUser | null> {

        const result = await this.databaseService.query<PublicUserRow>(
            `
            SELECT
                id,
                name,
                email,
                phone_number AS "phoneNumber",
                role,
                created_at AS "createdAt",
                updated_at AS "updatedAt"

            FROM users
            WHERE id = $1
            LIMIT 1
            `,
            [id],
        );

        return result.rows[0]
            ? this.toPublicUser(result.rows[0])
            : null;
    }


    // Update user profile
    async updateProfile(
        id: string,
        data: UpdateProfileData,
    ): Promise<PublicUser> {

        if (
            data.name === undefined &&
            data.phoneNumber === undefined
        ) {
            throw new BadRequestException(
                'At least one profile field is required',
            );
        }

        try {

            const result = await this.databaseService.query<PublicUserRow>(
                `
                UPDATE users
                SET
                    name = COALESCE($2, name),
                    phone_number = COALESCE($3, phone_number),
                    updated_at = NOW()

                WHERE id = $1

                RETURNING
                    id,
                    name,
                    email,
                    phone_number AS "phoneNumber",
                    role,
                    created_at AS "createdAt",
                    updated_at AS "updatedAt"
                `,
                [
                    id,
                    data.name ?? null,
                    data.phoneNumber ?? null,
                ],
            );

            if (result.rows.length === 0) {
                throw new NotFoundException('User not found');
            }

            return this.toPublicUser(result.rows[0]);

        } catch (error) {

            if (error instanceof NotFoundException) {
                throw error;
            }

            this.handleDatabaseError(error);

        }
    }


    // Convert database user into safe public user
    private toPublicUser(user: PublicUserRow): PublicUser {

        return {
            id: user.id,
            name: user.name,
            email: user.email,
            phoneNumber: user.phoneNumber,
            role: user.role,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        };

    }


    // Handle unique constraint violations
    private handleDatabaseError(error: unknown): never {

        if (isUniqueViolation(error)) {

            if (error.constraint === 'uq_users_email') {
                throw new ConflictException(
                    'Email is already registered',
                );
            }

            if (error.constraint === 'uq_users_phone_number') {
                throw new ConflictException(
                    'Phone number is already registered',
                );
            }

            throw new ConflictException(
                'A record with these details already exists',
            );

        }

        throw error;

    }

}