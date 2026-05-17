# 押したのだあれ？

各自のスマホで「はい/いいえ」を秘密投票し、**「何人が押したか」だけを公開**するパーティーゲームです。
誰が押したかを当て合って盛り上がろう！

## ゲームの遊び方

1. ホスト（幹事）がルームを作成 → **4文字のコード**が表示される
2. 参加者がコードを入力してルームに参加
3. ホストがお題を入力（またはランダム選択）して「ゲームスタート！」を押す
4. 全員が自分のスマホで「はい」or「いいえ」を秘密裏に回答
5. ホストが「結果を発表！」を押すと **YES の人数だけ** 表示される
6. 「誰が押したの！？」とワイワイ楽しもう
7. 次のお題へ繰り返し

---

## セットアップ手順

### 1. Firebase プロジェクトを作成する

1. [Firebase コンソール](https://console.firebase.google.com/) にアクセス（Googleアカウントが必要）
2. 「プロジェクトを追加」をクリック
3. プロジェクト名を入力（例: `oshita-game`）
4. Google Analytics は「今は必要ない」で OK → 「プロジェクトを作成」

### 2. Realtime Database を有効化する

1. 左サイドバーから「構築 → Realtime Database」を選択
2. 「データベースを作成」をクリック
3. ロケーションは **asia-southeast1（シンガポール）** を推奨
4. セキュリティルールは「テストモードで開始」を選択（後で変更します）

### 3. セキュリティルールを設定する

Realtime Database の「ルール」タブを開き、以下に変更して「公開」をクリック：

```json
{
  "rules": {
    "rooms": {
      "$roomId": {
        ".read": true,
        ".write": true,
        "votes": {
          ".read": false,
          "$playerId": {
            ".write": true
          }
        }
      }
    }
  }
}
```

> **説明:** プレイヤーの個票（votes）は他のユーザーが読めないよう保護されます。
> 結果発表時にホストが集計し、個票は自動削除されます。

### 4. ウェブアプリを登録して設定をコピーする

1. Firebase コンソールの「プロジェクトの概要」で「</>（ウェブ）」アイコンをクリック
2. アプリのニックネームを入力（例: `oshita-web`）→「アプリを登録」
3. 表示される設定コードをコピー：
   ```javascript
   const firebaseConfig = {
     apiKey: "AIzaSy...",
     authDomain: "your-project.firebaseapp.com",
     databaseURL: "https://your-project-default-rtdb.firebaseio.com",
     projectId: "your-project",
     storageBucket: "your-project.appspot.com",
     messagingSenderId: "123456789",
     appId: "1:123456789:web:abcdef"
   };
   ```
4. このプロジェクトの **`firebase-config.js`** を開き、`YOUR_...` の部分を上記の値で置き換える

### 5. GitHub Pages で公開する

```bash
# リポジトリを GitHub に作成してプッシュ
git init
git add .
git commit -m "初回コミット"
git branch -M main
git remote add origin https://github.com/あなたのユーザー名/oshitadada.git
git push -u origin main
```

GitHub のリポジトリページで：
1. 「Settings」→「Pages」を開く
2. Source を「Deploy from a branch」→ Branch: `main` / `/ (root)` に設定
3. 「Save」を押すと数分後に公開される

公開URL例: `https://あなたのユーザー名.github.io/oshitadada/`

---

## ファイル構成

```
oshitadada-re/
├── index.html          # メインアプリ（1ファイルSPA）
├── style.css           # スタイルシート
├── app.js              # ゲームロジック・Firebase連携
├── questions.js        # お題リスト（60問以上）
├── firebase-config.js  # Firebase設定（要編集）
└── README.md           # このファイル
```

---

## ローカルで動作確認する

Firebase を設定した後、ローカルで確認するには簡易HTTPサーバーを使う：

```bash
# Python 3 の場合
python3 -m http.server 8080

# Node.js の場合
npx serve .
```

その後 `http://localhost:8080` をブラウザで開く。

> ⚠️ `file://` プロトコルでは Firebase が動作しません。必ず HTTP サーバー経由で開いてください。

---

## よくある質問

**Q: 何人まで同時に遊べますか？**  
A: Firebase 無料プラン（Spark）で十分です。同時接続100まで無料で、10〜11人なら余裕です。

**Q: 誰が何を押したかバレますか？**  
A: バレません。個票データは結果発表時に削除されます。UIにも表示されません。

**Q: ゲームが終わったらデータはどうなりますか？**  
A: 「ゲーム終了」を押すとルームのデータは残りますが、新しいルームコードは上書きされません。
必要であれば Firebase コンソールから手動削除できます。

**Q: ルームコードは毎回変わりますか？**  
A: はい。ルームを作るたびに新しい4文字コードが発行されます。

---

## 技術スタック

- フロントエンド: Vanilla HTML/CSS/JavaScript
- リアルタイムDB: Firebase Realtime Database
- ホスティング: GitHub Pages
