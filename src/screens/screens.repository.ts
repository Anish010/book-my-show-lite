import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { Screen } from './types/screen.types';
import { ScreenSeat } from './types/screen-seat.types';
import { UpdateScreenDto } from './dto/update-screen.dto';

@Injectable()
export class ScreensRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAllActive(): Promise<Screen[]> {
    const result = await this.databaseService.query<Screen>(`
      SELECT
        id::text AS id,
        screen_number AS "screenNumber",
        name,
        first_show_time::text AS "firstShowTime",
        last_show_start_time::text AS "lastShowStartTime",
        timezone,
        is_active AS "isActive",
        created_at AS "createdAt"
      FROM screens
      WHERE is_active = TRUE
      ORDER BY screen_number;
    `);

    return result.rows;
  }

  async findAll(): Promise<Screen[]> {
    const result = await this.databaseService.query<Screen>(`
      SELECT
        id::text AS id,
        screen_number AS "screenNumber",
        name,
        first_show_time::text AS "firstShowTime",
        last_show_start_time::text AS "lastShowStartTime",
        timezone,
        is_active AS "isActive",
        created_at AS "createdAt"
      FROM screens
      ORDER BY screen_number;
    `);

    return result.rows;
  }

  async findById(
    id: string,
    activeOnly = false,
  ): Promise<Screen | null> {
    const result = await this.databaseService.query<Screen>(
      `
        SELECT
          id::text AS id,
          screen_number AS "screenNumber",
          name,
          first_show_time::text AS "firstShowTime",
          last_show_start_time::text AS "lastShowStartTime",
          timezone,
          is_active AS "isActive",
          created_at AS "createdAt"
        FROM screens
        WHERE id = $1::bigint
          ${activeOnly ? 'AND is_active = TRUE' : ''}
        LIMIT 1;
      `,
      [id],
    );

    return result.rows[0] ?? null;
  }

  async findSeatsByScreenId(screenId: string): Promise<ScreenSeat[]> {
    const result = await this.databaseService.query<ScreenSeat>(
      `
        SELECT
          id::text AS id,
          screen_id::text AS "screenId",
          seat_label AS "seatLabel",
          row_label AS "rowLabel",
          seat_number AS "seatNumber",
          seat_type AS "seatType",
          base_price_paise::text AS "basePricePaise",
          created_at AS "createdAt"
        FROM screen_seats
        WHERE screen_id = $1::bigint
        ORDER BY row_label, seat_number;
      `,
      [screenId],
    );

    return result.rows;
  }

  async update(
    id: string,
    dto: UpdateScreenDto,
  ): Promise<Screen | null> {
    const values: unknown[] = [id];
    const assignments: string[] = [];

    if (dto.name !== undefined) {
      values.push(dto.name.trim());
      assignments.push(`name = $${values.length}`);
    }

    if (dto.firstShowTime !== undefined) {
      values.push(dto.firstShowTime);
      assignments.push(`first_show_time = $${values.length}::time`);
    }

    if (dto.lastShowStartTime !== undefined) {
      values.push(dto.lastShowStartTime);
      assignments.push(`last_show_start_time = $${values.length}::time`);
    }

    if (dto.isActive !== undefined) {
      values.push(dto.isActive);
      assignments.push(`is_active = $${values.length}`);
    }

    if (assignments.length === 0) {
      return this.findById(id);
    }

    const result = await this.databaseService.query<Screen>(
      `
        UPDATE screens
        SET ${assignments.join(', ')}
        WHERE id = $1::bigint
        RETURNING
          id::text AS id,
          screen_number AS "screenNumber",
          name,
          first_show_time::text AS "firstShowTime",
          last_show_start_time::text AS "lastShowStartTime",
          timezone,
          is_active AS "isActive",
          created_at AS "createdAt";
      `,
      values,
    );

    return result.rows[0] ?? null;
  }
}