import 'reflect-metadata';
import { startServer } from './bootstrap.js';
import { readHostedConfig } from './config/hosted.js';

void startServer(() => readHostedConfig(process.env));
