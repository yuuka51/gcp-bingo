# Google Cloud公式アイコンの配置

Google Cloudの公式アイコンはリポジトリへコミットしません。本番を準備する担当者が、[Google Cloud Architecture Center](https://cloud.google.com/architecture/icons)から公式アイコン一式を取得し、利用条件を確認したうえで `public/icons/` に配置します。

## ZIPから一覧とビンゴ用JSONを生成する

公式ページからダウンロードした `category-icons.zip` と `core-products-icons.zip` を `~/Downloads/` に置き、リポジトリのルートで次を実行します。

```sh
python3 scripts/generate-gcp-icon-topics.py
```

`generated/gcp-icons/` に、展開したSVG/PNG、`icon-names.json`、`topics.json`、`unsupported-names.json` が生成されます。別の場所にあるZIPは `--category-zip` と `--core-zip` で指定できます。出力先を変える場合は、Gitの追跡対象にならないリポジトリ外の専用ディレクトリを `--output` で指定します。既存ディレクトリは、このスクリプトが前回生成したことを示すマーカーファイルがある場合だけ置換します。

生成後は `topics.json` をビンゴのお題として利用できます。必要なSVGは `generated/gcp-icons/icons/` から `public/icons/` へコピーします。未対応になったファイルと理由は `unsupported-names.json` で確認します。同じ出力先で再実行すると、安全な一時ディレクトリで生成を完了してから前回分を置換します。

元ZIP、既定の生成先と生成中の一時ディレクトリ、`public/icons/` の公式アイコンは `.gitignore` の対象です。`placeholder.svg` とこのディレクトリのREADMEだけを追跡します。

## 手動配置

1. 公式ページからアイコン一式を取得する。
2. SVGを次の対応表のファイル名へ変更する。
3. `public/icons/` へ配置する。
4. `public/samples/topics.sample.json` を読み込み、全30件が表示されることを確認する。
5. 見つからないアイコンは `placeholder.svg` のまま運用できる。

## `iconKey` とファイル名

| iconKey | ファイル名 |
|---|---|
| compute-engine | `compute-engine.svg` |
| cloud-run | `cloud-run.svg` |
| gke | `gke.svg` |
| app-engine | `app-engine.svg` |
| cloud-functions | `cloud-functions.svg` |
| cloud-storage | `cloud-storage.svg` |
| cloud-sql | `cloud-sql.svg` |
| alloydb | `alloydb.svg` |
| spanner | `spanner.svg` |
| firestore | `firestore.svg` |
| bigtable | `bigtable.svg` |
| memorystore | `memorystore.svg` |
| bigquery | `bigquery.svg` |
| dataflow | `dataflow.svg` |
| dataproc | `dataproc.svg` |
| pubsub | `pubsub.svg` |
| composer | `composer.svg` |
| looker | `looker.svg` |
| vertex-ai | `vertex-ai.svg` |
| vision-ai | `vision-ai.svg` |
| speech-to-text | `speech-to-text.svg` |
| translation | `translation.svg` |
| vpc | `vpc.svg` |
| cloud-load-balancing | `cloud-load-balancing.svg` |
| cloud-cdn | `cloud-cdn.svg` |
| cloud-dns | `cloud-dns.svg` |
| iam | `iam.svg` |
| secret-manager | `secret-manager.svg` |
| cloud-logging | `cloud-logging.svg` |
| cloud-monitoring | `cloud-monitoring.svg` |
| cloud-build | `cloud-build.svg` |
| artifact-registry | `artifact-registry.svg` |
| cloud-scheduler | `cloud-scheduler.svg` |
| cloud-tasks | `cloud-tasks.svg` |
| eventarc | `eventarc.svg` |
| cloud-armor | `cloud-armor.svg` |
| cloud-kms | `cloud-kms.svg` |
| cloud-deploy | `cloud-deploy.svg` |
| workflows | `workflows.svg` |
| cloud-trace | `cloud-trace.svg` |
| document-ai | `document-ai.svg` |
| filestore | `filestore.svg` |
