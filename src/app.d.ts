declare global {
    namespace App {
        interface Platform {
            env: {
                DB: D1Database;
                CAPTCHA_SECRET: string;
                JWT_ENCODING_SECRET: string;
            };
        }
    }
}

export {};
