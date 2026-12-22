#!/bin/sh
# Copies the curated Roborazzi screenshots into docs/store/android/screenshots.
# Run after: cd android && fs-gradle recordRoborazziDebug
#
# The phone screenshots lead with dark mode (ink), one per tab, from the rendered
# reference images. Large-screen and 200% text sets are the light renders.
set -eu

root=$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)
src="$root/android/app/src/test/screenshots"
dst="$root/docs/store/android/screenshots"
mkdir -p "$dst"
rm -f "$dst"/*.png

copy() {
  from="$src/$1"
  to="$dst/$2.png"
  if [ ! -f "$from" ]; then
    echo "missing Roborazzi screenshot: $from" >&2
    exit 1
  fi
  cp "$from" "$to"
}

copy onboarding-welcome-dark.png 01-onboarding-welcome
copy onboarding-sign-in-code-dark.png 02-onboarding-sign-in
copy onboarding-about-you-dark.png 03-onboarding-about-you
copy onboarding-goal-dark.png 04-onboarding-goal
copy onboarding-connect-sources-dark.png 05-onboarding-connect
copy onboarding-ai-consent-dark.png 06-onboarding-ai-consent
copy onboarding-ai-key-dark.png 07-onboarding-ai-key
copy onboarding-first-sync-done-dark.png 08-onboarding-first-sync
copy onboarding-first-plan-dark.png 09-onboarding-first-plan
copy today-first-screen-dark.png 10-today
copy train-content-done-dark.png 11-train
copy fuel-fuel-content-dark.png 12-fuel
copy fuel-recipe-content-dark.png 12b-recipe
copy shop-list-content-dark.png 13-shop
copy shop-pantry-content-dark.png 13b-pantry
copy shop-price-book-content-dark.png 13c-price-book
copy shop-receipt-review-dark.png 13d-receipt
copy coach-empty-dark.png 14-coach
copy coach-conversation-dark.png 15-coach-conversation
copy settings-home-content-dark.png 16-settings
copy settings-account-content-dark.png 17-settings-account
copy settings-connections-content-dark.png 18-settings-connections
copy settings-ai-no-key-dark.png 19-settings-ai
copy settings-privacy-content-dark.png 20-settings-privacy
copy settings-agents-content-dark.png 21-settings-agents
copy settings-appearance-content-dark.png 22-settings-appearance
copy settings-about-dark.png 23-settings-about
copy train-planned-detail-dark.png 24-planned-workout
copy train-workout-detail-dark.png 25-workout-detail
copy today-first-screen-font200.png 30-today-large-text
copy train-content-font200.png 31-train-large-text
copy fuel-fuel-content-font200.png 32-fuel-large-text
copy shop-list-content-font200.png 33-shop-large-text
copy coach-conversation-font200.png 34-coach-large-text
copy settings-home-content-font200.png 35-settings-large-text
copy large-screen-today.png 40-tablet-today
copy large-screen-train.png 41-tablet-train
copy large-screen-fuel.png 42-tablet-fuel
copy large-screen-shop.png 43-tablet-shop
copy large-screen-coach.png 44-tablet-coach
copy large-screen-settings.png 45-tablet-settings
copy launcher-icon.png 50-launcher-icon
copy launcher-icon-themed.png 51-themed-icon
copy splash.png 52-splash

count=$(find "$dst" -name '*.png' | wc -l | tr -d ' ')
echo "Exported $count screenshots to $dst"
