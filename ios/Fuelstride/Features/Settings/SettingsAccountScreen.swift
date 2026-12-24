import FuelstrideDesign
import FuelstrideKit
import SwiftUI

private struct ProfileEditorSheetItem: Identifiable {
    let model: SettingsProfileEditorViewModel
    var id: ObjectIdentifier { ObjectIdentifier(model) }
}

private struct MealEditorSheetItem: Identifiable {
    let model: MealPreferencesViewModel
    var id: ObjectIdentifier { ObjectIdentifier(model) }
}

/// The Account screen: email, profile, sign out and account deletion.
struct SettingsAccountScreen: View {
    @State private var model: SettingsAccountViewModel
    @State private var editorSheet: ProfileEditorSheetItem?
    @State private var mealEditor: MealEditorSheetItem?

    init(model: SettingsAccountViewModel) {
        _model = State(initialValue: model)
    }

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                SettingsLoadingSection(title: "Account")
            case .empty:
                Screen {
                    EmptyState(
                        title: "No account details",
                        message: "Sign in again to load your account.",
                        systemImage: .account,
                        actionTitle: "Try again"
                    ) {
                        Task { await model.load() }
                    }
                }
            case .error(let error):
                SettingsErrorState(title: "Couldn't load your account", error: error) {
                    Task { await model.load() }
                }
            case .content(let content, let isStale):
                contentScreen(content, isStale: isStale)
            }
        }
        .navigationTitle("Account")
        .task { await model.loadIfNeeded() }
        .sheet(item: $editorSheet) { sheet in
            SettingsProfileEditorScreen(
                model: sheet.model,
                onClose: { editorSheet = nil },
                onSaved: { response in
                    model.applySavedProfile(response)
                    editorSheet = nil
                }
            )
        }
        .sheet(item: $mealEditor) { sheet in
            MealPreferencesSheet(
                model: sheet.model,
                onClose: { mealEditor = nil },
                onSaved: { response in
                    model.applySavedProfile(response)
                    mealEditor = nil
                }
            )
        }
        .alert("Delete your account?", isPresented: deleteConfirmation) {
            SwiftUI.Button("Cancel", role: .cancel) {
                model.cancelDeleteAccount()
            }
            SwiftUI.Button("Delete account", role: .destructive) {
                Task { await model.confirmDeleteAccount() }
            }
        } message: {
            Text(
                "This permanently deletes your account and all your data, including workouts, plans, "
                    + "meals, grocery lists and prices. This can't be undone."
            )
        }
    }

    @ViewBuilder
    private func contentScreen(_ content: SettingsAccountContent, isStale: Bool) -> some View {
        Screen {
            detailsCard(content)
            GoalRow()
            profileCard(content)
            mealCard
            if let deleteError = model.deleteError {
                Banner(
                    "Couldn't delete your account",
                    message: deleteError.message,
                    kind: .error
                )
            }
            actionsCard
        }
        .toast(isStale ? "Showing saved details. Connect to the internet to refresh your account." : nil)
    }

    private func detailsCard(_ content: SettingsAccountContent) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text("Account", role: .titleMedium)
                SettingsValueRow(label: "Email", value: content.email)
                SettingsValueRow(label: "Member since", value: content.memberSinceText)
            }
        }
    }

    private func profileCard(_ content: SettingsAccountContent) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text("Profile", role: .titleMedium)
                SettingsValueRow(label: "Name", value: content.displayNameText)
                SettingsValueRow(label: "Sex", value: content.sexText)
                SettingsValueRow(label: "Birth year", value: content.birthYearText)
                SettingsValueRow(label: "Height", value: content.heightText)
                SettingsValueRow(label: "Weight", value: content.weightText)
                Button("Edit profile", variant: .tonal, fillsWidth: true) {
                    openEditor()
                }
                .padding(.top, GeneratedTokens.Spacing.sm)
            }
        }
    }

    private var mealCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text("Meals", role: .titleMedium)
                Text(
                    "Allergies, dietary pattern, dislikes, cooking time and household size.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
                Button("Edit meal preferences", variant: .tonal, fillsWidth: true) {
                    mealEditor = MealEditorSheetItem(model: model.makeMealPreferencesEditor())
                }
                .padding(.top, GeneratedTokens.Spacing.sm)
            }
        }
    }

    private var actionsCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Button("Sign out", variant: .outlined, fillsWidth: true) {
                    Task { await model.signOut() }
                }
                .disabled(model.isSigningOut || model.isDeleting)
                if model.isSigningOut {
                    SettingsProgressRow(message: "Signing out")
                }
                Button(variant: .outlined, fillsWidth: true) {
                    model.requestDeleteAccount()
                } label: {
                    SettingsDestructiveLabel(title: "Delete account")
                }
                .disabled(model.isSigningOut || model.isDeleting)
                if model.isDeleting {
                    SettingsProgressRow(message: "Deleting your account")
                }
                Text(
                    "Deleting your account removes all of your data from Fuelstride. "
                        + "This can't be undone.",
                    role: .bodySmall,
                    colorRole: .onSurfaceVariant
                )
            }
        }
    }

    private func openEditor() {
        if let editor = model.makeProfileEditor() {
            editorSheet = ProfileEditorSheetItem(model: editor)
        }
    }

    private var deleteConfirmation: Binding<Bool> {
        Binding(
            get: { model.isShowingDeleteConfirmation },
            set: { isPresented in
                if !isPresented {
                    model.cancelDeleteAccount()
                }
            }
        )
    }
}

/// The edit-profile sheet form.
struct SettingsProfileEditorScreen: View {
    let model: SettingsProfileEditorViewModel
    let onClose: () -> Void
    let onSaved: (MeResponse) -> Void

    private var sexOptions: [Sex?] {
        [nil] + Sex.allCases.map { Optional($0) }
    }

    var body: some View {
        Sheet("Edit profile", onClose: onClose) {
            Text(
                "All fields are optional. They help estimate energy needs, training load and recovery.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                TextField(
                    "Display name",
                    text: Binding(
                        get: { model.displayName },
                        set: { model.displayName = $0 }
                    ),
                    prompt: "Alex Tane"
                )
                if let message = model.displayNameError {
                    SettingsFieldError(message: message)
                }
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                TextField(
                    "Birth year",
                    text: Binding(
                        get: { model.birthYear },
                        set: { model.birthYear = $0 }
                    ),
                    prompt: "1990"
                )
                .keyboardType(.numberPad)
                if let message = model.birthYearError {
                    SettingsFieldError(message: message)
                }
            }
            Picker(
                "Sex (optional)",
                selection: Binding(
                    get: { model.sex },
                    set: { model.sex = $0 }
                ),
                options: sexOptions
            ) { sex in
                sex.map(SettingsLabels.sex) ?? "Not set"
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                TextField(
                    "Height",
                    text: Binding(
                        get: { model.heightCm },
                        set: { model.heightCm = $0 }
                    ),
                    prompt: "175 cm"
                )
                .keyboardType(.decimalPad)
                if let message = model.heightError {
                    SettingsFieldError(message: message)
                }
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                TextField(
                    "Weight",
                    text: Binding(
                        get: { model.weightKg },
                        set: { model.weightKg = $0 }
                    ),
                    prompt: "72.5 kg"
                )
                .keyboardType(.decimalPad)
                if let message = model.weightError {
                    SettingsFieldError(message: message)
                }
            }
            if let saveError = model.saveError {
                Banner(
                    "Couldn't save your profile",
                    message: saveError.message,
                    kind: .error
                )
            }
            Button("Save changes", variant: .filled, fillsWidth: true) {
                Task {
                    if await model.save(), let response = model.savedResponse {
                        onSaved(response)
                    }
                }
            }
            .disabled(model.isSaving)
            if model.isSaving {
                SettingsProgressRow(message: "Saving your profile")
            }
            Button("Cancel", variant: .outlined, fillsWidth: true, action: onClose)
                .disabled(model.isSaving)
        }
    }
}

/// A short inline validation message below a field.
struct SettingsFieldError: View {
    let message: String

    var body: some View {
        Text(message, role: .bodySmall, colorRole: .error)
            .accessibilityLabel("Error: \(message)")
    }
}
