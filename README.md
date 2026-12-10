# Google Cloud ビンゴ

Google Cloudサービスをお題にした、約100人・30分の会場イベント向けビンゴアプリです。Firebase Hosting、Cloud Firestore、Firebase Authenticationの匿名認証だけを使用し、アプリ本体はHTML・CSS・JavaScriptをビルドせずに配信します。

## 主な機能

- JSONによるお題30件前後の登録
- 参加用QRコード、5×5カード、抽選済みマスの穴開け
- ビンゴ通知、タイムキーパー、達成者一覧
- 抽選結果に基づくランキング、同順位のじゃんけん補助
- 発表済み順位だけを映す全画面リーダーボード

仕様は [`docs/spec.md`](docs/spec.md)、運用手順は [`docs/operations.md`](docs/operations.md)を参照してください。

## 必要なもの

- Docker Desktop（推奨。テスト用のNode.jsとJavaをコンテナに含みます）
- Firebase CLIを直接使う場合はNode.js 22以上
- FirebaseのSparkプランで作成したプロジェクト

## ローカル設定

実際の設定ファイルはコミットしません。

```bash
cp public/firebase-config.example.js public/firebase-config.js
cp .firebaserc.example .firebaserc
```

FirebaseコンソールでWebアプリを登録し、`public/firebase-config.js` のプレースホルダーを表示された値へ置き換えます。`.firebaserc` の `YOUR_FIREBASE_PROJECT_ID` も置き換えます。

Authenticationで匿名ログインを有効にし、Firestoreデータベースを作成してください。Firestoreのリージョンは後から変更できません。

## テスト

推奨のDocker実行では、ホストにJavaをインストールする必要はありません。

```bash
docker compose -f compose.test.yaml run --rm --build test
```

このコマンドは単体テストとFirestore Emulator上のSecurity Rulesテストを実行します。

ホスト環境で直接実行する場合は、Node.js 22以上とJDK 11以上が必要です。

```bash
cd tests
npm ci
npm test
npm run test:rules
```

## Emulatorでの起動

依存関係を準備します。

```bash
cd tests
npm ci
cd ..
```

Firebase設定をローカル用に作成した後、次を実行します。

```bash
tests/node_modules/.bin/firebase emulators:start --project demo-gcp-bingo
```

ホスト環境で直接起動した場合は、ブラウザで http://127.0.0.1:5000 を開きます。

Docker Composeで起動する場合は次を実行し、http://127.0.0.1:5001 を開きます。

```bash
docker compose up --build emulator
```

Chromeが `/Applications/Google Chrome.app` にあるmacOSでは、別のホストタブによる同時抽選から20人の全員発表までを自動確認できます。

```bash
node scripts/browser-integration-test.mjs
```

Chromeの場所が異なる場合は `CHROME_BIN` を指定します。

停止する場合は次を実行します。

```bash
docker compose down
```

## Secret scan

Gitleaks 8.30.1をチェックサム検証後に取得して実行します。

```bash
./scripts/setup-git-hooks.sh
./scripts/secret-scan.sh --all
./scripts/test-secret-scan.sh
```

詳しい方針と漏えい時対応は [`docs/security.md`](docs/security.md)を参照してください。

## お題とアイコン

- サンプル: `public/samples/topics.sample.json`
- 本番推奨: 30件前後（目安29〜31件）
- 公式アイコン: [`docs/icons.md`](docs/icons.md)の手順で `public/icons/` へ配置
- アイコンがない場合: `placeholder.svg` を表示

サンプルの説明文は、本番前に内容担当者が確認してください。

## 自動デプロイ

`main` へのpushで、テストとsecret scanの成功後にGitHub ActionsがFirebase Hosting、Firestore Rules、Indexesをデプロイします。認証はGitHub OIDCとWorkload Identity Federationを使い、サービスアカウント鍵やFirebase CLIトークンは使いません。公式アイコンは、デプロイのたびに公式ページで公開されているZIPから取得します(`scripts/fetch-gcp-icons.py`)。初回設定と運用は [`docs/deploy.md`](docs/deploy.md) を参照してください。

## 手動デプロイ

本番前に、Rulesテスト、secret scan、実機リハーサルを完了してください。

```bash
tests/node_modules/.bin/firebase login
tests/node_modules/.bin/firebase deploy --only firestore:rules,firestore:indexes,hosting
```

サービスアカウントJSONやFirebase CLIトークンをリポジトリやGitHub Secretsへ保存しないでください。

## 運用上の注意

- ホストは、ルームを作成した同じ端末・同じブラウザを使い続けてください。サイトデータを消すと復旧できません。
- 参加者も同じブラウザを使ってください。QRリーダー内ブラウザと通常ブラウザが異なると、別の匿名UIDになります。
- 参加者名には本名ではなくニックネームを使用してください。
- URLを知る人は誰でも入室できます。
- ルームを作成できるのは、`admins/{uid}` にUIDを登録したブラウザだけです。`config/open` ドキュメントがある間は、誰でも作成できます。登録と切り替えの手順は [`docs/operations.md`](docs/operations.md) を参照してください。
- URLの共有範囲や`noindex`はアクセス制御ではありません。
- 本番前に [`docs/operations.md`](docs/operations.md) の担当、リハーサル、障害時の代替進行を確認してください。

## ライセンス

MIT License。Google Cloudのサービス名と公式アイコンには、それぞれの権利者の条件が適用されます。
