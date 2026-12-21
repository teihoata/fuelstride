package nz.fuelstride.app.feature.shop

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.core.model.Aisle
import nz.fuelstride.core.model.PriceEstimateBasis
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.UnitPriceBasis
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private data class ShopShot(val name: String, val content: @androidx.compose.runtime.Composable () -> Unit)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class ShopScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val retailers = listOf(Retailer.PAKNSAVE, Retailer.WOOLWORTHS_NZ, Retailer.NEW_WORLD)

    private val listItems = listOf(
        sampleItem(),
        sampleItem(
            id = SECOND_ITEM_ID,
            name = "Apples",
            quantity = 6.0,
            unit = QuantityUnit.EACH,
            aisle = Aisle.PRODUCE,
            estimate = sampleEstimate(cents = 299, basis = PriceEstimateBasis.NATIONAL_AVERAGE, observedAt = null)
        )
    )

    private fun listContent(
        isStale: Boolean = false,
        pendingCount: Int = 0,
        pendingIds: Set<String> = emptySet(),
        checkedIds: Set<String> = emptySet()
    ): ShopListState.Content {
        val items = listItems.map { item ->
            if (item.id in checkedIds) item.copy(checked = true) else item
        }
        val list = sampleList(items = items)
        return ShopListState.Content(
            ShopListData(
                list = list,
                estimate = sampleEstimateResponse(totalCents = 749, items = items),
                isStale = isStale,
                retailers = retailers,
                pendingSyncCount = pendingCount,
                pendingItemIds = pendingIds
            )
        )
    }

    private fun receiptLine(
        id: String,
        name: String,
        retailer: Retailer,
        priceCents: Long,
        included: Boolean = true
    ): ReceiptLine = ReceiptLine(
        id = id,
        name = name,
        brand = "Harraways",
        barcode = "9400000000012",
        retailer = retailer,
        storeName = "New World Victoria Park",
        packSize = 1000.0,
        packUnit = "g",
        priceCents = priceCents,
        unitPriceCents = priceCents,
        unitPriceBasis = UnitPriceBasis.KG,
        isSpecial = true,
        observedAt = "2026-12-20T03:15:00Z",
        included = included
    )

    private val reviewLines = listOf(
        receiptLine("line-1", "Rolled oats", Retailer.NEW_WORLD, 549),
        receiptLine("line-2", "Apples", Retailer.PAKNSAVE, 399)
    )

    private fun listShots(): List<ShopShot> = listOf(
        ShopShot("list-loading") { ShopContent(ShopListState.Loading, ShopCallbacks()) },
        ShopShot("list-empty") { ShopContent(ShopListState.Empty, ShopCallbacks()) },
        ShopShot("list-error") {
            ShopContent(
                ShopListState.Error(LoadErrorKind.API, "Something went wrong loading your list."),
                ShopCallbacks()
            )
        },
        ShopShot("list-content") { ShopContent(listContent(), ShopCallbacks()) },
        ShopShot("list-offline") {
            ShopContent(
                listContent(
                    isStale = true,
                    pendingCount = 1,
                    pendingIds = setOf(ITEM_ID),
                    checkedIds = setOf(ITEM_ID)
                ),
                ShopCallbacks()
            )
        }
    )

    private fun pantryShots(): List<ShopShot> = listOf(
        ShopShot("pantry-loading") { PantryContent(PantryUiState(PantryListState.Loading), PantryCallbacks()) },
        ShopShot("pantry-empty") { PantryContent(PantryUiState(PantryListState.Empty), PantryCallbacks()) },
        ShopShot("pantry-error") {
            PantryContent(
                PantryUiState(PantryListState.Error(LoadErrorKind.API, "Something went wrong loading your pantry.")),
                PantryCallbacks()
            )
        },
        ShopShot("pantry-content") {
            PantryContent(
                PantryUiState(
                    PantryListState.Content(
                        items = listOf(
                            samplePantryItem(),
                            samplePantryItem(
                                id = "01936c8e-1c2a-7000-8000-000000000016",
                                name = "Harraways oats",
                                quantity = 1.0,
                                unit = QuantityUnit.EACH,
                                expiresOn = null
                            )
                        ),
                        isStale = false,
                        pendingSyncCount = 0
                    )
                ),
                PantryCallbacks()
            )
        },
        ShopShot("pantry-offline") {
            PantryContent(
                PantryUiState(
                    PantryListState.Content(
                        items = listOf(samplePantryItem()),
                        isStale = true,
                        pendingSyncCount = 1
                    )
                ),
                PantryCallbacks()
            )
        }
    )

    private fun priceBookShots(): List<ShopShot> = listOf(
        ShopShot("price-book-loading") { PriceBookContent(PriceBookState.Loading, PriceBookCallbacks()) },
        ShopShot("price-book-error") {
            PriceBookContent(
                PriceBookState.Error(LoadErrorKind.OFFLINE, "Connect to add prices to your price book."),
                PriceBookCallbacks()
            )
        },
        ShopShot("price-book-content") {
            PriceBookContent(
                PriceBookState.Content(
                    retailers = retailers,
                    form = PriceFormState(
                        name = "Rolled oats",
                        brand = "Harraways",
                        retailer = Retailer.NEW_WORLD,
                        storeName = "New World Victoria Park",
                        packSize = "500",
                        packUnit = "g",
                        price = "4.50",
                        isSpecial = true
                    )
                ),
                PriceBookCallbacks()
            )
        },
        ShopShot("price-book-validation") {
            PriceBookContent(
                PriceBookState.Content(
                    retailers = retailers,
                    form = PriceFormState(name = "Rolled oats", packSize = "500", packUnit = "g", price = "four"),
                    error = "Enter a price in dollars, like 5.49."
                ),
                PriceBookCallbacks()
            )
        },
        ShopShot("price-book-saved") {
            PriceBookContent(
                PriceBookState.Content(
                    retailers = retailers,
                    form = PriceFormState(retailer = Retailer.NEW_WORLD),
                    notice = "Price saved for Rolled oats."
                ),
                PriceBookCallbacks()
            )
        }
    )

    private fun receiptShots(): List<ShopShot> = listOf(
        ShopShot("receipt-source") { ReceiptContent(ReceiptState.Source, null, ReceiptCallbacks()) },
        ShopShot("receipt-reading") { ReceiptContent(ReceiptState.Reading, null, ReceiptCallbacks()) },
        ShopShot("receipt-review") {
            ReceiptContent(ReceiptState.Review(reviewLines), null, ReceiptCallbacks())
        },
        ShopShot("receipt-review-error") {
            ReceiptContent(
                ReceiptState.Review(
                    lines = listOf(reviewLines[1]),
                    error = "You're offline. 1 of 2 lines were saved. Connect to save the rest."
                ),
                null,
                ReceiptCallbacks()
            )
        },
        ShopShot("receipt-saved") { ReceiptContent(ReceiptState.Saved(2), null, ReceiptCallbacks()) },
        ShopShot("receipt-error") {
            ReceiptContent(
                ReceiptState.Error(
                    kind = LoadErrorKind.API,
                    message = "Couldn't read the receipt. Try another photo.",
                    canRetry = true
                ),
                null,
                ReceiptCallbacks()
            )
        },
        ShopShot("receipt-offline") {
            ReceiptContent(
                ReceiptState.Error(
                    kind = LoadErrorKind.OFFLINE,
                    message = "You're offline. Connect to read a receipt.",
                    canRetry = true
                ),
                null,
                ReceiptCallbacks()
            )
        }
    )

    @Test
    fun lightScreenshots() {
        captureAll(
            dark = false,
            suffix = "light",
            shots =
                listShots() + pantryShots() + priceBookShots() + receiptShots()
        )
    }

    @Test
    fun darkScreenshots() {
        val shots = listOf(
            ShopShot("list-content") { ShopContent(listContent(), ShopCallbacks()) },
            ShopShot("pantry-content") {
                PantryContent(
                    PantryUiState(
                        PantryListState.Content(
                            items = listOf(samplePantryItem()),
                            isStale = false,
                            pendingSyncCount = 0
                        )
                    ),
                    PantryCallbacks()
                )
            },
            ShopShot("price-book-content") {
                PriceBookContent(
                    PriceBookState.Content(
                        retailers = retailers,
                        form = PriceFormState(
                            name = "Rolled oats",
                            packSize = "500",
                            packUnit = "g",
                            price = "4.50",
                            retailer = Retailer.PAKNSAVE
                        )
                    ),
                    PriceBookCallbacks()
                )
            },
            ShopShot("receipt-review") {
                ReceiptContent(ReceiptState.Review(reviewLines), null, ReceiptCallbacks())
            }
        )
        captureAll(dark = true, suffix = "dark", shots = shots)
    }

    private fun captureAll(dark: Boolean, suffix: String, shots: List<ShopShot>) {
        val selected = mutableIntStateOf(0)
        composeRule.setContent {
            FuelstrideTheme(darkTheme = dark, dynamicColor = false) {
                Box(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.surface)) {
                    shots[selected.intValue].content()
                }
            }
        }
        shots.forEachIndexed { index, shot ->
            composeRule.runOnIdle { selected.intValue = index }
            composeRule.waitForIdle()
            composeRule.onRoot().captureRoboImage("src/test/screenshots/shop-${shot.name}-$suffix.png")
        }
    }
}
