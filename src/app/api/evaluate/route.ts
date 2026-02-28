import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";

const apiKey = process.env.GEMINI_API_KEY;
const genAI = new GoogleGenerativeAI(apiKey || "");

export async function POST(req: Request) {
    if (!apiKey) {
        return NextResponse.json(
            { error: "GEMINI_API_KEY が設定されていません。環境変数を確認してください。" },
            { status: 500 }
        );
    }

    try {
        const body = await req.json();
        const { prompt, text } = body;

        if (!prompt || !text) {
            return NextResponse.json(
                { error: "プロンプトと対象テキストは必須です。" },
                { status: 400 }
            );
        }

        // gemini-2.5-flash: 最新の高速かつコスト効率の高い汎用モデル
        const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

        const fullPrompt = `${prompt}\n\n対象のテキスト:\n${text}`;

        const result = await model.generateContent(fullPrompt);
        const response = await result.response;
        const outputText = response.text();

        return NextResponse.json({ result: outputText });
    } catch (error: any) {
        console.error("Gemini API Error:", error);
        return NextResponse.json(
            { error: error.message || "評価中にエラーが発生しました。" },
            { status: 500 }
        );
    }
}
