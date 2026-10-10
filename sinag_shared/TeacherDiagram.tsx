import React, { useState } from 'react';
import { Image, View, Modal, TouchableOpacity, StyleSheet, Dimensions, Text, ScrollView } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { MaterialIcons } from '@expo/vector-icons';

type SinagDiagramProps = {
  type: 'none' | 'svg' | 'image_url';
  data: string | null;
  altText?: string;
};

export default function SinagDiagram({ type, data, altText }: SinagDiagramProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  if (!data || type === 'none') {
    return null;
  }

  const { width } = Dimensions.get('window');
  // Default inline width
  const inlineWidth = width - 40;
  // Assuming a standard aspect ratio 320x220 from our generator
  const inlineHeight = (inlineWidth * 220) / 320;

  const renderContent = (isFull: boolean) => {
    const renderWidth = isFull ? width - 20 : inlineWidth;
    const renderHeight = isFull ? (renderWidth * 220) / 320 : inlineHeight;

    if (type === 'svg') {
      // Ensure SVG is responsive by adding width and height to the xml string if missing
      return (
        <View style={{ width: renderWidth, height: renderHeight, alignItems: 'center', justifyContent: 'center' }}>
           <SvgXml xml={data} width="100%" height="100%" />
        </View>
      );
    } else if (type === 'image_url') {
      return (
        <Image
          source={{ uri: data }}
          style={{ width: renderWidth, height: renderHeight, borderRadius: 12 }}
          resizeMode="contain"
          accessibilityLabel={altText || "Math diagram"}
        />
      );
    }
    return null;
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => setIsFullscreen(true)}
        style={styles.card}
        accessibilityRole="button"
        accessibilityLabel={altText || "Math diagram. Tap to enlarge."}
      >
        {renderContent(false)}
        <View style={styles.zoomBadge}>
          <MaterialIcons name="zoom-out-map" size={16} color="#fff" />
        </View>
      </TouchableOpacity>

      <Modal visible={isFullscreen} transparent={true} animationType="fade" onRequestClose={() => setIsFullscreen(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.closeButton}
            accessibilityRole="button" accessibilityLabel="Close diagram"
            onPress={() => setIsFullscreen(false)}
          >
            <MaterialIcons name="close" size={32} color="#fff" />
          </TouchableOpacity>

          {/* We use ScrollView with zoom scale for iOS, and standard scroll for Android */}
          <ScrollView
            contentContainerStyle={styles.modalContent}
            maximumZoomScale={3}
            minimumZoomScale={1}
            centerContent={true}
          >
            <View style={styles.fullScreenCard}>
              {renderContent(true)}
              {altText ? (
                <Text style={styles.altText}>{altText}</Text>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 16,
    alignItems: 'center',
    width: '100%',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    position: 'relative',
    overflow: 'hidden'
  },
  zoomBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    borderRadius: 20,
    padding: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
    padding: 8,
  },
  modalContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  fullScreenCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
  },
  altText: {
    marginTop: 16,
    color: '#64748b',
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 20,
  }
});
