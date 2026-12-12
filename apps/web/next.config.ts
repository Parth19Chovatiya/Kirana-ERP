import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@kirana-erp/shared'],
  outputFileTracingRoot: path.resolve(__dirname, '../../'),
};

export default nextConfig;
