import { DataSource } from 'typeorm';
import { scriptDatabaseUrl } from './config/scriptDatabase';

const renderDataSource = new DataSource({
  type: 'postgres',
  url: scriptDatabaseUrl(),
  ssl: { rejectUnauthorized: false },
  entities: ['src/models/**/*.ts'],
  migrations: ['src/database/migrations/**/*.ts'],
  synchronize: false,
  logging: true,
});

const runMigrations = async () => {
  try {
    await renderDataSource.initialize();
    console.log('Connected to Render database');
    
    const migrations = await renderDataSource.runMigrations();
    console.log(`Executed ${migrations.length} migrations`);
    
    await renderDataSource.destroy();
    console.log('Migrations complete');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
};

runMigrations();