import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { REPLICATE_API_KEY } from './config';

const DAILY_ADVICE = [
  "Small steps every day lead to big changes.",
  "Rest is just as important as effort.",
  "You don't have to be perfect to be wonderful.",
  "Drink some water and take a deep breath.",
  "One kind word today can change someone's world.",
  "It's okay to say no to things that drain you.",
  "Progress, not perfection.",
  "You've handled hard things before. You'll handle this too.",
  "Celebrate the small wins — they add up.",
  "Being yourself is always enough.",
  "Your feelings are valid, even the messy ones.",
  "Today is a good day to try something new.",
  "Don't compare your chapter 1 to someone else's chapter 20.",
  "Rest without guilt. You've earned it.",
  "The best view comes after the hardest climb.",
  "You are more capable than you think.",
  "Let go of what you can't control.",
  "Someone out there is grateful you exist.",
  "Growth is uncomfortable — that means it's working.",
  "Be patient with yourself.",
  "Ask for help when you need it. That's strength.",
  "Protect your peace.",
  "You don't need to earn your rest.",
  "Focus on what you can do, not what you can't.",
  "Every expert was once a beginner.",
  "Your effort matters even when results are slow.",
  "Take a moment to appreciate how far you've come.",
  "Kindness to yourself is not weakness.",
  "Mistakes are proof you're trying.",
  "Today counts. Make it count for you.",
  "Boundaries are a form of self-respect.",
  "You have survived every bad day so far — 100% success rate.",
  "Curiosity is a superpower. Stay curious.",
  "The world is better with you in it.",
  "One day at a time.",
  "You are allowed to outgrow old versions of yourself.",
];

function getTodaysAdvice() {
  const today = new Date();
  const dayOfYear = Math.floor(
    (today - new Date(today.getFullYear(), 0, 0)) / 86400000
  );
  return DAILY_ADVICE[dayOfYear % DAILY_ADVICE.length];
}

const PETS = {
  cat: { moods: ['😺', '😸', '😻', '🐱'], name: 'Biscuit' },
  dog: { moods: ['🐶', '🐕', '🥰', '🐾'], name: 'Waffles' },
};

export default function App() {
  const advice = getTodaysAdvice();
  const [petType, setPetType] = useState('cat');
  const [petIndex, setPetIndex] = useState(0);
  const [petPhoto, setPetPhoto] = useState(null);
  const [petVideo, setPetVideo] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStatus, setGenerationStatus] = useState('');
  const bounceAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const { moods, name } = PETS[petType];

  function switchPet(type) {
    setPetType(type);
    setPetIndex(0);
  }

  function handleEmojiPress() {
    setPetIndex((i) => (i + 1) % moods.length);
    Animated.sequence([
      Animated.spring(scaleAnim, { toValue: 1.3, useNativeDriver: true, speed: 30 }),
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, speed: 20 }),
    ]).start();
    Animated.sequence([
      Animated.timing(bounceAnim, { toValue: -20, duration: 120, useNativeDriver: true }),
      Animated.timing(bounceAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start();
  }

  async function pickPhoto() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow access to your photo library in Settings.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled) {
      setPetPhoto(result.assets[0].uri);
      setPetVideo(null);
    }
  }

  function removePhoto() {
    setPetPhoto(null);
    setPetVideo(null);
  }

  async function generateAnimation() {
    if (REPLICATE_API_KEY === 'YOUR_REPLICATE_API_KEY_HERE') {
      Alert.alert(
        'API Key needed',
        'Open config.js and paste your Replicate API key. Get one free at replicate.com'
      );
      return;
    }

    setIsGenerating(true);
    setGenerationStatus('Reading photo...');

    try {
      const base64 = await FileSystem.readAsStringAsync(petPhoto, {
        encoding: FileSystem.EncodingType.Base64,
      });

      setGenerationStatus('Sending to AI...');

      const createRes = await fetch(
        'https://api.replicate.com/v1/models/stability-ai/stable-video-diffusion/predictions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${REPLICATE_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            input: {
              input_image: `data:image/jpeg;base64,${base64}`,
              video_length: 'loop',
              fps_id: 8,
              motion_bucket_id: 127,
              cond_aug: 0.02,
            },
          }),
        }
      );

      const prediction = await createRes.json();
      if (prediction.error) throw new Error(prediction.error);

      setGenerationStatus('Animating your pet...\nThis takes about 30–60 seconds');
      const videoUrl = await pollForResult(prediction.id);
      setPetVideo(videoUrl);
    } catch (e) {
      Alert.alert('Something went wrong', e.message || 'Could not animate photo. Try again.');
    } finally {
      setIsGenerating(false);
      setGenerationStatus('');
    }
  }

  async function pollForResult(predictionId) {
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const res = await fetch(
        `https://api.replicate.com/v1/predictions/${predictionId}`,
        { headers: { Authorization: `Bearer ${REPLICATE_API_KEY}` } }
      );
      const p = await res.json();
      if (p.status === 'succeeded') {
        return Array.isArray(p.output) ? p.output[0] : p.output;
      }
      if (p.status === 'failed') {
        throw new Error(p.error || 'Animation failed on server');
      }
    }
    throw new Error('Timed out — the AI is busy. Try again in a moment.');
  }

  function renderPetArea() {
    // Animated real pet video
    if (petVideo) {
      return (
        <View style={styles.petMediaContainer}>
          <Video
            source={{ uri: petVideo }}
            style={styles.petMedia}
            isLooping
            shouldPlay
            isMuted
            resizeMode={ResizeMode.COVER}
          />
          <TouchableOpacity style={styles.changePhotoBtn} onPress={pickPhoto}>
            <Text style={styles.changePhotoBtnText}>Change photo</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // Photo selected — waiting to animate or generating
    if (petPhoto) {
      return (
        <View style={styles.petMediaContainer}>
          <Image source={{ uri: petPhoto }} style={styles.petMedia} />
          {isGenerating ? (
            <View style={styles.generatingOverlay}>
              <ActivityIndicator color="#FFF" size="large" />
              <Text style={styles.generatingText}>{generationStatus}</Text>
            </View>
          ) : (
            <View style={styles.photoActions}>
              <TouchableOpacity style={styles.animateBtn} onPress={generateAnimation}>
                <Text style={styles.animateBtnText}>✨  Animate with AI</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={removePhoto}>
                <Text style={styles.removeBtnText}>Remove photo</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      );
    }

    // Default emoji pet
    return (
      <TouchableWithoutFeedback onPress={handleEmojiPress}>
        <Animated.View
          style={[
            styles.petContainer,
            { transform: [{ translateY: bounceAnim }, { scale: scaleAnim }] },
          ]}
        >
          <Text style={styles.pet}>{moods[petIndex]}</Text>
        </Animated.View>
      </TouchableWithoutFeedback>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      <Text style={styles.dateLabel}>
        {new Date().toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        })}
      </Text>

      <Text style={styles.heading}>Your daily word</Text>

      <View style={styles.adviceCard}>
        <Text style={styles.adviceText}>{advice}</Text>
      </View>

      <Text style={styles.tapHint}>
        {petVideo ? `${name} says hi!` : petPhoto ? '' : 'Tap your pet!'}
      </Text>

      {renderPetArea()}

      <Text style={styles.petName}>{name}</Text>

      {!petPhoto && (
        <TouchableOpacity style={styles.uploadBtn} onPress={pickPhoto}>
          <Text style={styles.uploadBtnText}>📷  Use my real pet</Text>
        </TouchableOpacity>
      )}

      <View style={styles.picker}>
        <TouchableWithoutFeedback onPress={() => switchPet('cat')}>
          <View style={[styles.pickerBtn, petType === 'cat' && styles.pickerBtnActive]}>
            <Text style={styles.pickerEmoji}>🐱</Text>
            <Text style={[styles.pickerLabel, petType === 'cat' && styles.pickerLabelActive]}>Cat</Text>
          </View>
        </TouchableWithoutFeedback>
        <TouchableWithoutFeedback onPress={() => switchPet('dog')}>
          <View style={[styles.pickerBtn, petType === 'dog' && styles.pickerBtnActive]}>
            <Text style={styles.pickerEmoji}>🐶</Text>
            <Text style={[styles.pickerLabel, petType === 'dog' && styles.pickerLabelActive]}>Dog</Text>
          </View>
        </TouchableWithoutFeedback>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8F0',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  dateLabel: {
    fontSize: 14,
    color: '#B89880',
    letterSpacing: 0.5,
    marginBottom: 8,
    fontWeight: '500',
  },
  heading: {
    fontSize: 22,
    fontWeight: '700',
    color: '#3D2C1E',
    marginBottom: 20,
    letterSpacing: 0.3,
  },
  adviceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 24,
    paddingHorizontal: 28,
    shadowColor: '#C4A882',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
    marginBottom: 32,
    width: '100%',
  },
  adviceText: {
    fontSize: 20,
    lineHeight: 30,
    color: '#3D2C1E',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  tapHint: {
    fontSize: 13,
    color: '#C4A882',
    marginBottom: 12,
    letterSpacing: 0.3,
    height: 18,
  },
  // Emoji pet
  petContainer: {
    padding: 8,
  },
  pet: {
    fontSize: 96,
  },
  // Photo / video pet
  petMediaContainer: {
    alignItems: 'center',
  },
  petMedia: {
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: '#F0E6D8',
  },
  generatingOverlay: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  generatingText: {
    color: '#FFF',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 19,
  },
  photoActions: {
    marginTop: 14,
    alignItems: 'center',
    gap: 10,
  },
  animateBtn: {
    backgroundColor: '#7A5C42',
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 20,
  },
  animateBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 15,
  },
  removeBtnText: {
    color: '#B89880',
    fontSize: 13,
  },
  changePhotoBtn: {
    marginTop: 12,
  },
  changePhotoBtnText: {
    color: '#B89880',
    fontSize: 13,
  },
  petName: {
    marginTop: 10,
    fontSize: 18,
    fontWeight: '600',
    color: '#7A5C42',
    letterSpacing: 0.5,
  },
  uploadBtn: {
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: '#C4A882',
    borderRadius: 20,
    paddingVertical: 9,
    paddingHorizontal: 20,
  },
  uploadBtnText: {
    color: '#7A5C42',
    fontWeight: '600',
    fontSize: 14,
  },
  picker: {
    flexDirection: 'row',
    marginTop: 20,
    gap: 12,
  },
  pickerBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 16,
    backgroundColor: '#F0E6D8',
  },
  pickerBtnActive: {
    backgroundColor: '#7A5C42',
  },
  pickerEmoji: {
    fontSize: 28,
  },
  pickerLabel: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '600',
    color: '#B89880',
  },
  pickerLabelActive: {
    color: '#FFFFFF',
  },
});
