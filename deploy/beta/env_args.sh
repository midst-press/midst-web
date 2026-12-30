# shellcheck shell=bash
# env_args.sh -- the --env and --profile options every deploy script takes (midst-infra #257). Sourced, not run.
#
#   --env ENV      beta (the default), staging or live. Every stack, bucket and role the script names is
#                  midst-press-<ENV>-... . With no --env the script behaves as it always did, for the beta.
#   --profile P    the AWS CLI profile to act as. REQUIRED with --env, even --env beta (except deploy_site.sh --site,
#                  below): a script told which
#                  environment but not which account would otherwise use whatever credentials are lying about,
#                  and a staging deploy into the beta account is the mistake this exists to refuse.
#
# A script sets DEPLOY_ENV_GIVEN=1 and DEPLOY_ENV, or DEPLOY_PROFILE, when it parses those options (it keeps DEPLOY_ENV
# at its default, beta, otherwise), then calls deploy_env_check once, after its option loop.
DEPLOY_ENV=beta
DEPLOY_ENV_GIVEN=0
DEPLOY_PROFILE=""

# Refuses (exit 1) a bad or unpaired --env/--profile. With --profile, makes that profile the one the AWS CLI uses:
# credentials in the environment would otherwise win over a profile, so they are dropped for this run.
# A script whose every target is given explicitly (deploy_site.sh --site, for a GitHub job with credentials in its
# environment and no profile; midst-infra #263) passes credentials-from-environment: --env is then allowed without
# --profile, and the script must check the targets' names against --env itself.
deploy_env_check() {
  case "$DEPLOY_ENV" in
    beta | staging | live) ;;
    *) echo "--env must be beta, staging or live, not '$DEPLOY_ENV'" >&2; exit 1 ;;
  esac
  if [ "$DEPLOY_ENV_GIVEN" = 1 ] && [ -z "$DEPLOY_PROFILE" ] && [ "${1:-}" != credentials-from-environment ]; then
    echo "--env needs --profile: say which AWS profile (account) $DEPLOY_ENV is in; nothing is guessed" >&2
    exit 1
  fi
  if [ -n "$DEPLOY_PROFILE" ]; then
    [[ "$DEPLOY_PROFILE" =~ ^[A-Za-z0-9][A-Za-z0-9_.@-]*$ ]] \
      || { echo "--profile must be an AWS profile name, not '$DEPLOY_PROFILE'" >&2; exit 1; }
    unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_DEFAULT_PROFILE
    export AWS_PROFILE="$DEPLOY_PROFILE"
  fi
}
