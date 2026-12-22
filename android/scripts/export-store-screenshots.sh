#!/bin/sh
# Copies the curated Roborazzi screenshots into docs/store/android/screenshots.
# Run after: cd android && fs-gradle recordRoborazziDebug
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

copy onboarding-welcome-light.png 01-onboarding-welcome
copy onboarding-sign-in-code-light.png 02-onboarding-sign-in
copy onboarding-about-you-light.png 03-onboarding-about-you
copy onboarding-goal-light.png 04-onboarding-goal
copy onboarding-connect-sources-light.png 05-onboarding-connect
copy onboarding-ai-consent-light.png 06-onboarding-ai-consent
copy onboarding-ai-key-light.png 07-onboarding-ai-key
copy onboarding-first-sync-done-light.png 08-onboarding-first-sync
copy onboarding-first-plan-light.png 09-onboarding-first-plan
copy store-tab-today.png 10-today
copy store-tab-train.png 11-train
copy store-tab-fuel.png 12-fuel
copy fuel-recipe-content-light.png 12b-recipe
copy store-tab-shop.png 13-shop
copy shop-pantry-content-light.png 13b-pantry
copy shop-price-book-content-light.png 13c-price-book
copy shop-receipt-review-light.png 13d-receipt
copy store-tab-coach.png 14-coach
copy coach-conversation-light.png 15-coach-conversation
copy store-settings.png 16-settings
copy settings-account-content-light.png 17-settings-account
copy settings-connections-content-light.png 18-settings-connections
copy settings-ai-no-key-light.png 19-settings-ai
copy settings-privacy-content-light.png 20-settings-privacy
copy settings-agents-content-light.png 21-settings-agents
copy settings-appearance-content-light.png 22-settings-appearance
copy settings-about-light.png 23-settings-about
copy train-planned-detail-light.png 24-planned-workout
copy train-workout-detail-light.png 25-workout-detail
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
