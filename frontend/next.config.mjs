import path from 'node:path';

const nextConfig = {
    distDir: process.env.EQMS_NEXT_DIST_DIR || '.next',
    devIndicators: false,
    webpack(config) {
        config.resolve.modules = [
            path.resolve(process.cwd(), 'node_modules'),
            ...(config.resolve.modules || []),
        ];
        return config;
    },
};

export default nextConfig;
