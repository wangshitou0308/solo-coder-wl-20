import 'dotenv/config';
import express = require('express');
import cors = require('cors');
import { Request, Response, NextFunction } from 'express';
import { initializeDatabase } from './config/data-source';
import { errorHandler } from './middleware/errorHandler';
import { NotFoundError } from './utils/errors';
import { config } from './config/env';
import routes from './routes';
import { authService } from './service/AuthService';

const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.use('/api/v1', routes);

app.use('*', (req: Request, res: Response, next: NextFunction) => {
  throw new NotFoundError('请求的资源不存在');
});

app.use(errorHandler);

async function startServer(): Promise<void> {
  try {
    await initializeDatabase();

    try {
      await authService.initAdmin();
      console.log('管理员账号初始化完成');
    } catch (adminError) {
      console.warn('管理员账号初始化失败（不影响启动):', adminError);
    }

    app.listen(config.app.port, () => {
      console.log(`服务器启动成功，监听端口: ${config.app.port}`);
      console.log(`环境: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    console.error('服务器启动失败:', error);
    process.exit(1);
  }
}

startServer();

export default app;
