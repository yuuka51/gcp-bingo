# セキュリティ運用ガイド

この文書は、Google Cloud ビンゴの開発・公開・運用で、秘密情報や個人情報をリポジトリへ混入させないための手順をまとめたものです。正式な受け入れ基準は `.kiro/specs/gcp-bingo/requirements.md`、実装方式は `.kiro/specs/gcp-bingo/design.md` を正とします。

## 1. 基本方針

- 公開リポジトリには、長期間有効な認証情報を置かない。
- `.gitignore`、ローカルフック、CI、GitHub Push Protectionを重ねて使う。
- ローカルフックは補助とし、GitHub Actionsのsecret scanを必須の最終チェックとする。
- CIデプロイでは、サービスアカウント鍵は使わず、GitHub ActionsのOIDCとGoogle Cloud Workload Identity Federationを使う。
- 秘密情報がリモートへ出た場合は、履歴の修正より先に、その認証情報を無効化・ローテーションする。

## 2. コミットしてはいけないもの

| 種類 | 例 |
|---|---|
| サービスアカウント鍵 | `*-service-account*.json`、JSON内の `private_key` / `client_email` |
| Application Default Credentials | `application_default_credentials.json` |
| 秘密鍵 | `*.pem`、`*.key`、`-----BEGIN PRIVATE KEY-----` |
| CLI・CIトークン | `FIREBASE_TOKEN`、アクセストークン、リフレッシュトークン |
| 実環境のローカル設定 | `firebase-config.js`、`.firebaserc`、`.env`、`.env.*` |
| 個人の認証ファイル | Google Cloud CLI、Firebase CLI、ブラウザ、OSの認証キャッシュ |

次のファイルはコミットできます。

- `firebase-config.example.js`: プレースホルダーだけを含む
- `.firebaserc.example`: プレースホルダーだけを含む
- `.env.example`: 必要になった場合のみ。実値を含めない

## 3. Firebase Web APIキーの扱い

FirebaseのWeb設定はブラウザで使用するため、デプロイ後は利用者から確認できます。Web APIキーをパスワードのように隠すことだけでは保護になりません。

このプロジェクトでは次の方針にします。

- 実値をリポジトリへコミットしない。
- Firestore Security Rulesをアクセス制御の正本にする。
- Google Cloud側で、APIキーの利用可能APIとHTTPリファラーを必要最小限に制限する。
- サービスアカウント鍵をブラウザコードへ置かない。
- `firebase-config.example.js` には、`YOUR_PROJECT_ID` などのプレースホルダーだけを書く。

## 4. 検査の多層化

### 4.1 `.gitignore`

誤って追跡対象にすることを防ぎます。ただし、すでに追跡されたファイルや、名前を変えた秘密情報は防げません。

### 4.2 pre-commit

ステージされた変更をGitleaksと禁止ファイル検査へ通します。コミットを作る前に止めるため、ローカルで最も早く気づけます。

### 4.3 pre-push

リモートとの差分に含まれるコミットを再検査します。pre-commitの設定漏れや、フック導入前のコミットを補います。

pre-pushは `--no-verify` で回避でき、clone時に自動設定されないため、単独では防衛線になりません。

### 4.4 GitHub Actions

次のイベントでsecret scanを実行します。

- Pull Request
- featureブランチへのpush
- `main` へのpush

次のいずれかを検出した場合は、ジョブを失敗させます。

- Gitleaksの検出
- コミット禁止ファイル
- GCPサービスアカウントJSONの特徴
- 秘密鍵ヘッダー
- CLI・CIトークンの特徴

CIはローカルフックを設定していない端末や、`--no-verify` で作られたコミットも検査します。

### 4.5 GitHub Secret Scanning / Push Protection

GitHubリポジトリのSecurity設定でSecret ScanningとPush Protectionを有効にします。GitHubが認識するトークンをpush時点で拒否する補助防衛線です。

## 5. ローカルセットアップ

実装後は、リポジトリをcloneした各端末で次を実行します。

```bash
./scripts/setup-git-hooks.sh
```

このスクリプトはGitのフック先を、リポジトリで管理する `.githooks/` に設定します。

```bash
git config core.hooksPath .githooks
```

手動検査は共通スクリプトから実行します。

```bash
./scripts/secret-scan.sh
```

Gitleaksのバージョンは `8.30.1` に固定し、`scripts/install-gitleaks.sh` がOS・CPUごとに固定したSHA-256チェックサムを検証してから取得します。ローカルとCIで同じバージョンを使います。

## 6. 誤検知の扱い

- 検査を無効化して通さない。
- まず、プレースホルダーやテストデータへ置き換えられないか確認する。
- 許可が必要な場合は、値そのものではなく、最小範囲のルールまたはファイルパスを `.gitleaks.toml` で許可する。
- 許可には、なぜ秘密情報ではないかをコメントとして残す。
- 広範囲な正規表現やリポジトリ全体の除外は作らない。

## 7. CIデプロイ

`main` へのpushでGitHub Actionsが自動デプロイします。構成は次のとおりです。設定手順は [`deploy.md`](deploy.md) を参照してください。

```text
GitHub Actions
  → GitHub OIDCトークン
  → Google Cloud Workload Identity Federation
  → 短時間だけ有効なGoogle Cloud認証
  → Firebase Hosting / Firestore Rulesをデプロイ
```

- サービスアカウントJSONをGitHub Secretsへ登録しない。
- デプロイ専用サービスアカウントには必要最小限の権限だけを付与する。
- GitHubのEnvironment保護と、デプロイ対象ブランチの制限を使う。
- Workload Identity Providerの属性条件で、このリポジトリの `main` ブランチかつ `production` Environmentのジョブだけを受け付ける。
- Firebase Web設定はGitHub Environment Variablesから生成する。公開情報なのでSecretsには置かない。

## 8. 秘密情報をpushした場合

1. **直ちに認証情報を無効化・ローテーションする。**
2. GitHub Actions、Issue、PRコメント、ログなど、別の露出先も確認する。
3. 新しい認証情報が必要なら、正しい保管先へ登録する。リポジトリには置かない。
4. 必要に応じてGit履歴から削除する。
5. secret scanを再実行する。
6. 原因と再発防止策を記録する。

履歴から削除しても、push済みの値は漏えいした前提で扱います。

## 9. 参加者データ

参加者名、UID、カード、ビンゴ時刻はFirestoreに保存されます。

- 入室画面で、本名ではなくニックネームの利用を案内する。
- ルームIDを知る人だけにURLを共有する。
- イベント後の保存期間と削除手順は、実装・運用タスクで確定する。
- 調査ログへ名前、UID、カード内容を必要以上に出さない。

## 10. 入力値とインジェクション対策

参加者名はSQLへ渡しません。Firestoreの固定されたドキュメントパスに文字列フィールドとして保存し、検索条件やパスの組み立てには使いません。そのため、SQL形式の文字列を入力してもSQLインジェクションは発生しません。

画面表示では `public/js/ui/dom.js` が `document.createTextNode` を使います。参加者名にHTMLのような文字列が含まれてもHTMLとして解釈されず、テキストとして表示されます。`innerHTML` へ参加者名を渡さない方針を維持します。

## 11. 依存関係の監査

テスト用依存は `tests/package-lock.json` で固定し、次を実行します。

```bash
cd tests
npm audit --audit-level=high
```

`@grpc/grpc-js` は修正版の `1.14.7` へoverrideしています。Firebase SDKのテスト用依存に含まれる `websocket-driver` は修正版の `0.8.3` へ更新しています。残るmoderate警告はFirebase CLIの推移依存で、アプリ本体へ配信されない開発・Emulator用コードです。互換性のある上流更新が公開された時点で追随し、highまたはcriticalが再発した場合はCI相当の検査を失敗として扱います。`npm audit fix --force` によるFirebase関連パッケージの大幅なダウングレードは行いません。

## 12. 実装時の確認項目

- [x] `.gitignore` に禁止ファイルを追加した
- [x] `firebase-config.example.js` と `.firebaserc.example` はプレースホルダーだけである
- [x] Gitleaksのバージョンを固定した
- [x] `scripts/secret-scan.sh` を作成した
- [x] pre-commitとpre-pushが共通スクリプトを呼ぶ
- [x] GitHub ActionsがPRとpushで動く
- [x] 意図的なダミー秘密情報を検出するCIテストがある
- [ ] GitHub Secret Scanning / Push Protectionを確認した（リポジトリ管理者が設定）
- [x] サービスアカウント鍵がリポジトリ、GitHub Secrets、ログにない
- [x] 漏えい時のローテーション手順をREADMEから参照できる
