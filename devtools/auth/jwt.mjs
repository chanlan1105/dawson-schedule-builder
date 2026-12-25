import { SignJWT } from "jose";
import { configDotenv } from "dotenv";

configDotenv();

const secret = process.env.JWT_ENCODING_SECRET;
if (!secret) {
    console.error("Error: JWT_ENCODING_SECRET is not set in environment or .env file.");
    process.exit(1);
}

const key = new TextEncoder().encode(secret);
const token = await new SignJWT({ admin: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("lucas")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);

console.log(token);
