import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import UIKit

/// The Agents screen: personal access tokens and how to connect an MCP agent.
@MainActor
struct SettingsAgentsScreen: View {
    @State private var model: SettingsAgentsViewModel

    init(model: SettingsAgentsViewModel) {
        _model = State(initialValue: model)
    }

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                SettingsLoadingSection(title: "Agents")
            case .error(let error):
                SettingsErrorState(title: "Couldn't load your agents", error: error) {
                    Task { await model.load() }
                }
            case .empty:
                contentScreen(isEmpty: true)
            case .content:
                contentScreen(isEmpty: false)
            }
        }
        .navigationTitle("Agents")
        .task { await model.loadIfNeeded() }
        .sheet(isPresented: createSheetBinding) {
            createSheet
        }
        .alert("Revoke this token?", isPresented: revokeBinding) {
            SwiftUI.Button("Cancel", role: .cancel) {
                model.cancelRevoke()
            }
            SwiftUI.Button("Revoke token", role: .destructive) {
                Task { await model.confirmRevoke() }
            }
        } message: {
            Text("Agents using this token will lose access straight away. This can't be undone.")
        }
    }

    private func contentScreen(isEmpty: Bool) -> some View {
        Screen {
            if let notice = model.notice {
                SettingsNoticeBanner(notice: notice) {
                    model.dismissNotice()
                }
            }
            if let error = model.revokeError {
                Banner(
                    "Couldn't revoke that token",
                    message: error.message,
                    kind: .error
                )
            }
            mcpCard
            tokensSection(isEmpty: isEmpty)
        }
    }

    private var mcpCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Connect an AI agent", role: .titleMedium)
                Text(
                    "Add this address as a Streamable HTTP MCP server in your agent:",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
                Surface(level: .highest, shape: .sm, padding: GeneratedTokens.Spacing.md) {
                    Text(model.mcpEndpoint, role: .bodyLarge)
                        .textSelection(.enabled)
                        .accessibilityLabel("MCP endpoint \(model.mcpEndpoint)")
                }
                Text(
                    "Use a personal access token as the Bearer token. Agents can only read the scopes "
                        + "you choose, and they never change your plans, meal plans or lists; they "
                        + "suggest changes for you to accept.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
            }
        }
    }

    private func tokensSection(isEmpty: Bool) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("Personal access tokens", role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            Button("Create a token", variant: .filled, fillsWidth: true) {
                model.beginCreateToken()
            }
            .disabled(!model.canCreateToken)
            if model.isRevoking {
                SettingsProgressRow(message: "Revoking token")
            }
            if isEmpty {
                Card {
                    Text(
                        "No tokens yet. Create one to connect an agent.",
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                }
            } else {
                ForEach(model.tokens, id: \.id) { token in
                    tokenCard(token)
                }
            }
        }
    }

    private func tokenCard(_ token: AccessToken) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text(token.name, role: .titleSmall)
                Text(scopeSummary(token.scopes), role: .bodySmall, colorRole: .onSurfaceVariant)
                Text("Created \(createdText(token.createdAt))", role: .bodySmall, colorRole: .onSurfaceVariant)
                Text(lastUsedText(token.lastUsedAt), role: .bodySmall, colorRole: .onSurfaceVariant)
                Button(variant: .outlined, fillsWidth: true) {
                    model.requestRevoke(token)
                } label: {
                    SettingsDestructiveLabel(title: "Revoke")
                }
                .disabled(model.isRevoking)
            }
        }
    }

    private func scopeSummary(_ scopes: [AccessTokenScope]) -> String {
        scopes.map { SettingsLabels.scopeTitle($0) }.joined(separator: ", ")
    }

    private func createdText(_ iso: String) -> String {
        SettingsFormat.dateTimeOrDate(iso) ?? iso
    }

    private func lastUsedText(_ iso: String?) -> String {
        guard let iso, let text = SettingsFormat.dateTime(iso) else {
            return "Never used"
        }
        return "Last used \(text)"
    }

    @ViewBuilder
    private var createSheet: some View {
        if let created = model.createdToken {
            SettingsCreatedTokenView(
                created: created,
                copied: model.secretCopied,
                onCopy: {
                    UIPasteboard.general.string = created.secret
                    model.markSecretCopied()
                },
                onDone: {
                    model.acknowledgeSecret()
                }
            )
        } else {
            SettingsCreateTokenView(model: model)
        }
    }

    private var createSheetBinding: Binding<Bool> {
        Binding(
            get: { model.isShowingCreateForm || model.createdToken != nil },
            set: { isPresented in
                if !isPresented {
                    if model.createdToken != nil {
                        model.acknowledgeSecret()
                    } else {
                        model.cancelCreateToken()
                    }
                }
            }
        )
    }

    private var revokeBinding: Binding<Bool> {
        Binding(
            get: { model.tokenPendingRevoke != nil },
            set: { isPresented in
                if !isPresented {
                    model.cancelRevoke()
                }
            }
        )
    }
}

/// The create-token form sheet.
struct SettingsCreateTokenView: View {
    let model: SettingsAgentsViewModel

    var body: some View {
        Sheet(
            "Create a token",
            onClose: { model.cancelCreateToken() },
            content: {
            Text(
                "Give the token a name so you can recognise it later, and choose what it can read.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                TextField(
                    "Token name",
                    text: Binding(
                        get: { model.tokenName },
                        set: { model.setTokenName($0) }
                    ),
                    prompt: "Training agent",
                    systemImage: .agents
                )
                if let message = model.nameError {
                    SettingsFieldError(message: message)
                }
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Scopes", role: .titleSmall)
                ForEach(AccessTokenScope.allCases, id: \.self) { scope in
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                        Switch(
                            SettingsLabels.scopeTitle(scope),
                            isOn: Binding(
                                get: { model.isScopeSelected(scope) },
                                set: { model.setScope(scope, isOn: $0) }
                            ),
                            accessibilityLabel: "Allow \(SettingsLabels.scopeTitle(scope)) scope"
                        )
                        Text(
                            SettingsLabels.scopeDetail(scope),
                            role: .bodySmall,
                            colorRole: .onSurfaceVariant
                        )
                    }
                    if scope != AccessTokenScope.allCases.last {
                        Divider()
                    }
                }
                if let message = model.scopeError {
                    SettingsFieldError(message: message)
                }
            }
            if let error = model.createError {
                Banner(
                    "Couldn't create the token",
                    message: error.message,
                    kind: .error
                )
            }
            Button("Create token", variant: .filled, fillsWidth: true) {
                Task { await model.createToken() }
            }
            .disabled(model.isSubmittingToken)
            if model.isSubmittingToken {
                SettingsProgressRow(message: "Creating your token")
            }
            Button("Cancel", variant: .outlined, fillsWidth: true) {
                model.cancelCreateToken()
            }
            .disabled(model.isSubmittingToken)
            }
        )
    }
}

/// Shows a new token secret once, with a copy action.
struct SettingsCreatedTokenView: View {
    let created: SettingsCreatedToken
    let copied: Bool
    let onCopy: () -> Void
    let onDone: () -> Void

    var body: some View {
        Sheet("Copy your token secret", onClose: onDone) {
            Banner(
                "Shown once",
                message: "Copy this secret now. You won't be able to see it again.",
                kind: .warning
            )
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text(created.name, role: .titleMedium)
                    Text(
                        created.scopes.map { SettingsLabels.scopeTitle($0) }.joined(separator: ", "),
                        role: .bodySmall,
                        colorRole: .onSurfaceVariant
                    )
                    Surface(level: .highest, shape: .sm, padding: GeneratedTokens.Spacing.md) {
                        Text(created.secret, role: .bodyLarge)
                            .textSelection(.enabled)
                            .accessibilityLabel("Token secret")
                    }
                }
            }
            Button(copied ? "Copied" : "Copy secret", variant: .filled, fillsWidth: true, action: onCopy)
            Button("Done", variant: .outlined, fillsWidth: true, action: onDone)
        }
    }
}
