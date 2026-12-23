import Foundation
import FuelstrideKit
import HealthKit

/// Asks HealthKit for the read types onboarding and the first sync need.
final class HealthKitSource: HealthSource, @unchecked Sendable {
    private let store = HKHealthStore()

    func requestAuthorization() async throws -> HealthPermissionStatus {
        guard HKHealthStore.isHealthDataAvailable() else {
            return .unavailable
        }
        // HealthKit reports only that the request completed, not whether read access was granted.
        do {
            try await store.requestAuthorization(
                toShare: Set<HKSampleType>(),
                read: Self.readTypes
            )
        } catch {
            let error = error as NSError
            throw HealthSourceError.fromHealthKit(
                domain: error.domain,
                code: error.code,
                description: error.localizedDescription
            )
        }
        return .requested
    }

    private static var readTypes: Set<HKObjectType> {
        var types: Set<HKObjectType> = [HKObjectType.workoutType()]
        let quantityIdentifiers: [HKQuantityTypeIdentifier] = [
            .heartRate,
            .restingHeartRate,
            .heartRateVariabilitySDNN,
            .stepCount,
            .vo2Max,
            .bodyMass,
            .bodyFatPercentage,
            .activeEnergyBurned,
            .basalEnergyBurned
        ]
        for identifier in quantityIdentifiers {
            if let type = HKObjectType.quantityType(forIdentifier: identifier) {
                types.insert(type)
            }
        }
        if let sleep = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) {
            types.insert(sleep)
        }
        return types
    }
}
