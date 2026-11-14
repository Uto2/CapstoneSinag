import { colors } from '../../../../sinag_shared/ui/tokens';
import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  frameLayer: { position: 'absolute', width: '100%', height: '100%', top: 0, left: 0 },

  // Main shop artwork and the grid placed inside it.
  screen: { flex: 1, backgroundColor: colors.canvas },
  viewport: { flex: 1, marginTop: -30, alignItems: 'center', justifyContent: 'flex-start', overflow: 'hidden' },
  stallInterior: { backgroundColor: 'transparent' },
  background: { backgroundColor: 'transparent', alignSelf: 'center' },
  artSlice: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  shopToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
  shopEyebrow: { color: '#FFE4B5', fontSize: 8, fontWeight: '800', letterSpacing: 1, flexShrink: 1 },
  catalogViewport: { flex: 1, minHeight: 0 },
  catalogContent: { paddingTop: 2, paddingBottom: 8 },
  shelf: { paddingHorizontal: 7, paddingTop: 2 },
  balance: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, backgroundColor: '#FFF1D5', borderWidth: 1, borderColor: '#D8B478' },
  balanceText: { color: '#865022', fontSize: 12, fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  productRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },

  // Category tabs.
  tabsWrap: { marginTop: 3, marginBottom: 10, padding: 3, borderRadius: 13, backgroundColor: '#D48834', borderWidth: 2, borderColor: '#E9B46B', borderBottomColor: '#A35E29' },
  tabs: { flexDirection: 'row', gap: 1 },
  tab: { flex: 1, minWidth: 0, minHeight: 38, gap: 3, paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  activeTab: { backgroundColor: '#FFF2C5', borderWidth: 1, borderColor: '#F8DA8B' },
  tabText: { color: '#684018', fontSize: 11, fontWeight: '900', textAlign: 'center' },
  activeTabText: { color: '#553A18' },
  tabUnderline: { position: 'absolute', bottom: 2, width: 20, height: 3, borderRadius: 2, backgroundColor: '#E07E36' },

  // Simple cards keep the product separate from its label and status.
  card: {
    width: '31.5%', height: 160, marginBottom: 12,
    borderRadius: 12,
    backgroundColor: '#FFFCF5', borderWidth: 1, borderColor: '#D8BC94',
    overflow: 'hidden',
  },
  cardInset: { flex: 1, padding: 6, overflow: 'hidden' },
  ownedButton: { backgroundColor: '#EBEBDD', borderColor: '#D4D5BF' },
  ownedText: { color: '#5F694A' },
  previewWrapper: {
    width: '100%', height: '48%', flexShrink: 0, borderRadius: 7, overflow: 'hidden',
    backgroundColor: '#FFF7E8',
    borderBottomWidth: 1, borderBottomColor: '#E8D4BE',
  },
  preview: {
    flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
  },
  bannerPreview: {
    backgroundColor: '#FFF7E8',
  },
  iconPreviewContainer: {
    backgroundColor: '#F4E7CE',
  },
  bannerImage: { width: '100%', height: '100%' },
  iconPreview: {
    width: 24, height: 24, borderRadius: 8, borderWidth: 2,
    borderColor: '#FFE9A8', backgroundColor: '#F5A514',
    alignItems: 'center', justifyContent: 'center',
  },
  cardBody: {
    height: 66, flexShrink: 0, width: '100%', paddingHorizontal: 1, paddingTop: 4, paddingBottom: 0,
    alignItems: 'center', justifyContent: 'space-between',
  },
  itemName: {
    color: '#57371F', fontSize: 13, fontWeight: '800', textAlign: 'center',
    lineHeight: 16, height: 32, flexShrink: 0, width: '100%',
  },
  itemType: {
    color: '#A97C50', fontSize: 9, fontWeight: '700', textAlign: 'center',
  },
  buyButton: {
    width: '100%', height: 28, flexShrink: 0, borderRadius: 8,
    backgroundColor: '#F4CB83', borderWidth: 1, borderColor: '#D6A15C',
    flexDirection: 'row', gap: 3, alignItems: 'center', justifyContent: 'center',
  },
  disabledButton: { backgroundColor: '#E0D4C3' },
  buyButtonText: { color: '#542F16', fontSize: 12, fontWeight: '900' },
  disabledText: { color: '#8A7B68' },

  // Loading placeholders use the same card spacing as real products.
  skeletonCard: {
    width: '31.5%', height: 160, marginBottom: 12,
    backgroundColor: '#FFF7E8', borderRadius: 10,
    borderWidth: 1, borderColor: '#D7A574', borderBottomWidth: 4, borderBottomColor: '#9E5B27',
    overflow: 'hidden',
  },
  skeletonIcon: {
    width: 24, height: 24, borderRadius: 8, borderWidth: 2,
    borderColor: '#FFE9A8', backgroundColor: '#F5A514',
    alignItems: 'center', justifyContent: 'center',
  },
  skeletonFrame: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 3,
    borderColor: '#FFE9A8', backgroundColor: '#F5A514',
  },
  skeletonName: { width: '85%', height: 12, marginTop: 4, borderRadius: 4, backgroundColor: '#E8D4BE' },
  skeletonName2: { width: '60%', height: 10, marginTop: 4, borderRadius: 4, backgroundColor: '#E8D4BE' },
  skeletonButton: { width: '90%', minHeight: 32, marginTop: 'auto', borderRadius: 6, backgroundColor: '#E0D4C3' },

  // Empty and error states.
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  message: { color: '#8A572D', textAlign: 'center', marginTop: 10, fontWeight: '700' },

});
