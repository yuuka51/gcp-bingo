# 自動デプロイ (CD)

`main` へのpush(PRのマージ)で、GitHub Actionsの [`deploy`](../.github/workflows/deploy.yml) ワークフローがFirebaseへデプロイします。Actionsタブから手動実行(`workflow_dispatch`)もできますが、デプロイジョブは `main` でだけ動きます。

## 流れ

```text
main へ push
  ├─ test         (単体テスト + Firestore Rulesテスト)
  └─ secret-scan  (Gitleaks)
        ↓ 両方成功
  deploy (GitHub Environment: production)
    1. GitHub OIDCトークン → Workload Identity Federation → デプロイ用SAの短期認証
    2. Variables の FIREBASE_WEB_CONFIG から public/firebase-config.js を生成
    3. 公式アイコンZIPを取得し、scripts/icon-sources.json の対応表で public/icons/ へ配置
    4. firebase deploy --only firestore:rules,firestore:indexes,hosting
```

- サービスアカウント鍵、Firebase CLIトークンは使いません。GitHub Secretsにも何も登録しません。
- 同時に走るデプロイは1本だけです(後続は前のデプロイ完了を待ちます)。
- 公式アイコンは、[Google Cloud公式アイコンページ](https://cloud.google.com/icons)で公開されているZIPをデプロイのたびに取得します。リポジトリにもGoogle Cloud側にも保存しません。
- 対応表のアイコンが1件でも見つからない場合は、本番のアイコンを欠けさせないようにデプロイを止めます。
- `main` へのpushでは `test` / `secret-scan` ワークフローも単独で動くため、テストが2回走ります。

## 初回設定

以下はプロジェクトのオーナー権限を持つ担当者が一度だけ行います。`PROJECT_ID` などは実際の値に置き換えてください。手順1の `gcloud` は、ローカルに入っていなければ [Cloud Shell](https://shell.cloud.google.com/) で実行できます。どの手順もSpark(無料)プランのまま行えます。

### 1. Google Cloud側

```bash
PROJECT_ID=your-firebase-project-id
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
REPO=yuuka51/gcp-bingo
POOL=github
PROVIDER=github-actions  # "gcp-" で始まるIDはGoogle予約のため使えない
SA=firebase-deployer

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com --project "$PROJECT_ID"

# デプロイ専用サービスアカウント
gcloud iam service-accounts create "$SA" --project "$PROJECT_ID" \
  --display-name "GitHub Actions Firebase deployer"
SA_EMAIL="${SA}@${PROJECT_ID}.iam.gserviceaccount.com"

for role in \
  roles/firebasehosting.admin \
  roles/firebaserules.admin \
  roles/datastore.indexAdmin \
  roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member "serviceAccount:${SA_EMAIL}" --role "$role" --condition None
done

# Workload Identity Pool / Provider
# このリポジトリの main ブランチ、かつ production Environment のジョブだけを受け付ける
gcloud iam workload-identity-pools create "$POOL" --project "$PROJECT_ID" \
  --location global --display-name "GitHub Actions"

gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" --project "$PROJECT_ID" \
  --location global --workload-identity-pool "$POOL" \
  --issuer-uri "https://token.actions.githubusercontent.com" \
  --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref,attribute.environment=assertion.environment" \
  --attribute-condition "assertion.repository=='${REPO}' && assertion.ref=='refs/heads/main' && assertion.environment=='production'"

gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" --project "$PROJECT_ID" \
  --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/attribute.repository/${REPO}"

echo "WIF_PROVIDER=projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/providers/${PROVIDER}"
echo "DEPLOY_SERVICE_ACCOUNT=${SA_EMAIL}"
```

`firebase deploy` が権限不足で失敗した場合は、エラーに出た権限を含む最小のロールだけを追加してください。オーナーや編集者ロールは付与しません。

### 2. アイコンの対応表

デプロイで配置するアイコンは [`scripts/icon-sources.json`](../scripts/icon-sources.json) で決まります。お題の `iconKey` ごとに、どの公式ZIP(`core` / `category` / `legacy`)のどの名前のアイコンを使うかを書きます。お題を追加したら、対応表にも追加してください(単体テストで漏れを検出します)。対応表の選び方は [`icons.md`](icons.md) と [`icon-coverage.md`](icon-coverage.md) を参照してください。

ローカルで確認する場合は、次を実行します。

```bash
python3 scripts/fetch-gcp-icons.py
```

### 3. GitHub側

リポジトリの Settings → Environments で `production` を作成します。

- **Deployment branches and tags**: `Selected branches and tags` にして `main` だけを許可
- **Environment variables**(Secretsではなく Variables に登録)

| 名前 | 値 |
|---|---|
| `FIREBASE_PROJECT_ID` | FirebaseプロジェクトID |
| `WIF_PROVIDER` | 手順1の最後に表示された `projects/.../providers/...` |
| `DEPLOY_SERVICE_ACCOUNT` | 手順1の最後に表示されたSAのメールアドレス |
| `FIREBASE_WEB_CONFIG` | FirebaseコンソールのWebアプリ設定をJSONにしたもの(下記) |

```json
{"apiKey":"...","authDomain":"PROJECT_ID.firebaseapp.com","projectId":"PROJECT_ID","storageBucket":"PROJECT_ID.firebasestorage.app","messagingSenderId":"...","appId":"..."}
```

Firebase Web設定はデプロイ後にブラウザから見える公開情報なので、Variablesで管理します([`security.md`](security.md) 3章)。`projectId` が `FIREBASE_PROJECT_ID` と一致しない場合、デプロイは失敗します。

承認を挟みたくなった場合は、同じ画面の **Required reviewers** を有効にするだけで、ワークフローを変えずに承認制へ切り替えられます。

## 運用

- イベント当日は `main` へマージしない。直前の変更は前日までにデプロイとリハーサルを終える。
- デプロイ履歴は Actions の `deploy` 実行結果と、Firebaseコンソールの Hosting リリース履歴(メッセージにコミットSHAを記録)で確認する。
- 問題が起きたら、FirebaseコンソールのHostingリリース履歴から前のバージョンへロールバックする。Rulesは修正をマージして再デプロイする。
- 手動デプロイ(README「手動デプロイ」)も引き続き使える。その場合も、先に `python3 scripts/fetch-gcp-icons.py` で `public/icons/` へ公式アイコンを配置してから実行する。

## 無効化

一時的に止めるときは、Actionsタブで `deploy` ワークフローを Disable します。恒久的に止めるときは、Workload Identity Providerを無効化(`gcloud iam workload-identity-pools providers disable`)してから、ワークフローを削除します。
