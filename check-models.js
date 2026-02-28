const fs = require('fs');

async function checkModels() {
    try {
        const env = fs.readFileSync('.env.local', 'utf-8');
        const match = env.match(/GEMINI_API_KEY="?([^"\n\r]+)"?/);
        if (!match) {
            console.error("API Key not found in .env.local");
            return;
        }
        const apiKey = match[1];

        // APIを呼び出して利用可能なモデル一覧を取得
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
        const data = await response.json();

        if (data.models) {
            console.log("=== 利用可能なモデル一覧 ===");
            data.models.forEach(model => {
                const methods = model.supportedGenerationMethods ? model.supportedGenerationMethods.join(', ') : 'None';
                console.log(`${model.name} (対応メソッド: ${methods})`);
            });
        } else {
            console.log("モデルの取得に失敗しました:", data);
        }
    } catch (e) {
        console.error("実行エラー:", e);
    }
}

checkModels();
