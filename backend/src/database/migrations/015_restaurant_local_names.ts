import { MigrationInterface, QueryRunner } from 'typeorm';

export class RestaurantLocalNames15000000000001 implements MigrationInterface {
  name = 'RestaurantLocalNames15000000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE restaurants
      ADD COLUMN IF NOT EXISTS name_ar varchar(255),
      ADD COLUMN IF NOT EXISTS name_fr varchar(255)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE restaurants
      DROP COLUMN IF EXISTS name_ar,
      DROP COLUMN IF EXISTS name_fr
    `);
  }
}
