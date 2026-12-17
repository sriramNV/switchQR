import 'reflect-metadata';
import { startServer } from './bootstrap.js';
import { readDemoConfig } from './config/demo.js';

void startServer(() => readDemoConfig(process.env));
